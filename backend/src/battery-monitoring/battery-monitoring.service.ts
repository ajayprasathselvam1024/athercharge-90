import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AutomationEventType,
  IntegrationAuthStatus,
  LogLevel,
  NotificationEventType,
  SessionStatus,
  StopReason,
} from '@prisma/client';
import { AtherProviderError } from '../ather-integration/errors/ather-provider.error';
import {
  ATHER_PROVIDER,
  AtherProvider,
} from '../ather-integration/interfaces/ather-provider.interface';
import { ChargingAutomationService } from '../charging-automation/charging-automation.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BatteryMonitoringService implements OnModuleInit {
  private readonly logger = new Logger(BatteryMonitoringService.name);
  private readonly HEARTBEAT_WRITE_INTERVAL_MS = 60_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly automationService: ChargingAutomationService,
    private readonly notificationsService: NotificationsService,
    @Inject(ATHER_PROVIDER) private readonly provider: AtherProvider,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT_ON_BOOT === 'true') {
      return;
    }
    await this.recoverOnStartup();
  }

  /**
   * Safely resumes active monitoring after backend restarts. Any session left in
   * CUTOFF_IN_PROGRESS without a verified stop is reconciled without re-issuing duplicate commands.
   */
  async recoverOnStartup(): Promise<void> {
    const staleInProgress = await this.prisma.chargingSession.findMany({
      where: { status: SessionStatus.CUTOFF_IN_PROGRESS },
      include: { remoteCommands: true, scooter: true },
    });

    for (const session of staleInProgress) {
      const verifiedCommand = session.remoteCommands.find(
        (cmd) => cmd.status === 'VERIFIED_SUCCESS',
      );
      if (verifiedCommand) {
        await this.prisma.chargingSession.update({
          where: { id: session.id },
          data: {
            status: SessionStatus.COMPLETED,
            stopReason: StopReason.AUTO_CUTOFF,
            cutoffVerified: true,
            endedAt: verifiedCommand.verifiedAt ?? new Date(),
          },
        });
      } else {
        await this.prisma.chargingSession.update({
          where: { id: session.id },
          data: {
            status: SessionStatus.FAILED,
            stopReason: StopReason.ERROR,
            endedAt: new Date(),
          },
        });
        await this.automationService.recordLog(
          session.scooterId,
          session.id,
          AutomationEventType.COMMAND_FAILED,
          LogLevel.WARN,
          'Session was interrupted during cutoff by backend restart; marked failed for safety',
        );
      }
    }
  }

  async pollAllScooters(): Promise<void> {
    const scooters = await this.prisma.scooter.findMany({
      include: {
        chargingSettings: true,
        integration: true,
      },
    });

    for (const scooter of scooters) {
      if (scooter.integration?.authStatus === IntegrationAuthStatus.DISCONNECTED) {
        continue;
      }
      await this.pollSingleScooter(scooter.id);
    }
  }

  async pollSingleScooter(scooterId: string): Promise<void> {
    const scooter = await this.prisma.scooter.findUnique({
      where: { id: scooterId },
      include: { chargingSettings: true, integration: true },
    });
    if (!scooter) {
      return;
    }

    const staleThresholdSec =
      this.configService.get<number>('ather.staleReadingThresholdSec') ?? 180;

    try {
      const [battery, charging] = await Promise.all([
        this.provider.getBatteryStatus(scooter.externalVehicleId),
        this.provider.getChargingStatus(scooter.externalVehicleId),
      ]);

      const sourceTimestamp =
        battery.timestamp.getTime() <= charging.timestamp.getTime()
          ? battery.timestamp
          : charging.timestamp;

      const ageSeconds = Math.max(
        0,
        Math.floor((Date.now() - sourceTimestamp.getTime()) / 1000),
      );
      const isStale = ageSeconds > staleThresholdSec;

      await this.persistReadingIfNeeded({
        scooterId: scooter.id,
        batteryPercent: battery.batteryPercent,
        isCharging: charging.isCharging,
        chargerConnected: charging.chargerConnected,
        isConnected: battery.isConnected && charging.isConnected,
        estimatedRangeKm: battery.estimatedRangeKm,
        sourceTimestamp,
        isStale,
      });

      await this.prisma.scooter.update({
        where: { id: scooter.id },
        data: {
          isConnected: battery.isConnected && charging.isConnected,
          lastBatteryPercent: battery.batteryPercent,
          lastChargingState: charging.chargingState,
          lastSyncedAt: sourceTimestamp,
        },
      });

      await this.prisma.scooterIntegration.updateMany({
        where: { scooterId: scooter.id },
        data: {
          authStatus: this.provider.isMock
            ? IntegrationAuthStatus.MOCK_ACTIVE
            : IntegrationAuthStatus.CONNECTED,
          lastSuccessSyncAt: new Date(),
          lastErrorMessage: null,
        },
      });

      await this.automationService.recordLog(
        scooter.id,
        null,
        AutomationEventType.BATTERY_READING_RECEIVED,
        LogLevel.INFO,
        `Battery ${battery.batteryPercent}% (${charging.chargingState}, stale=${isStale})`,
        {
          batteryPercent: battery.batteryPercent,
          isCharging: charging.isCharging,
          ageSeconds,
          isStale,
        },
      );

      await this.automationService.evaluateTelemetry({
        scooter,
        batteryPercent: battery.batteryPercent,
        isCharging: charging.isCharging,
        chargerConnected: charging.chargerConnected,
        chargingState: charging.chargingState,
        isConnected: battery.isConnected && charging.isConnected,
        sourceTimestamp,
        isStale,
      });
    } catch (err) {
      await this.handlePollFailure(scooter, err);
    }
  }

  private async persistReadingIfNeeded(params: {
    scooterId: string;
    batteryPercent: number;
    isCharging: boolean;
    chargerConnected: boolean;
    isConnected: boolean;
    estimatedRangeKm: number | null;
    sourceTimestamp: Date;
    isStale: boolean;
  }): Promise<void> {
    const latest = await this.prisma.batteryReading.findFirst({
      where: { scooterId: params.scooterId },
      orderBy: { receivedAt: 'desc' },
    });

    const elapsedMs = latest ? Date.now() - latest.receivedAt.getTime() : Infinity;
    const stateChanged =
      !latest ||
      latest.batteryPercent !== params.batteryPercent ||
      latest.isCharging !== params.isCharging ||
      latest.isConnected !== params.isConnected ||
      latest.isStale !== params.isStale;

    if (!stateChanged && elapsedMs < this.HEARTBEAT_WRITE_INTERVAL_MS) {
      return;
    }

    await this.prisma.batteryReading.create({
      data: {
        scooterId: params.scooterId,
        batteryPercent: params.batteryPercent,
        isCharging: params.isCharging,
        chargerConnected: params.chargerConnected,
        isConnected: params.isConnected,
        estimatedRangeKm: params.estimatedRangeKm,
        sourceTimestamp: params.sourceTimestamp,
        isStale: params.isStale,
      },
    });
  }

  private async handlePollFailure(
    scooter: { id: string; userId: string; name: string },
    err: unknown,
  ): Promise<void> {
    const message = err instanceof Error ? err.message : 'Unknown monitoring error';
    const hourBucket = new Date().toISOString().slice(0, 13);

    if (err instanceof AtherProviderError && err.code === 'AUTH_EXPIRED') {
      await this.prisma.scooterIntegration.updateMany({
        where: { scooterId: scooter.id },
        data: {
          authStatus: IntegrationAuthStatus.EXPIRED,
          lastErrorMessage: message,
        },
      });
      await this.automationService.recordLog(
        scooter.id,
        null,
        AutomationEventType.AUTH_EXPIRED,
        LogLevel.ERROR,
        `Monitoring stopped: ${message}`,
      );
      await this.notificationsService.send({
        userId: scooter.userId,
        eventType: NotificationEventType.AUTH_EXPIRED,
        title: 'Integration Auth Expired',
        body: `Please refresh credentials for ${scooter.name}. Battery monitoring paused.`,
        dedupeKey: `poll_auth_expired:${scooter.id}:${hourBucket}`,
      });
      return;
    }

    if (err instanceof AtherProviderError && err.code === 'SCOOTER_DISCONNECTED') {
      await this.prisma.scooter.update({
        where: { id: scooter.id },
        data: { isConnected: false },
      });
      await this.automationService.recordLog(
        scooter.id,
        null,
        AutomationEventType.API_CONNECTION_FAILURE,
        LogLevel.WARN,
        message,
      );
      await this.notificationsService.send({
        userId: scooter.userId,
        eventType: NotificationEventType.SCOOTER_DISCONNECTED,
        title: 'Scooter Disconnected',
        body: `${scooter.name} appears offline.`,
        dedupeKey: `poll_disconnected:${scooter.id}:${hourBucket}`,
      });
      return;
    }

    this.logger.warn(`Monitoring poll failed for scooter ${scooter.id}: ${message}`);
    await this.prisma.scooterIntegration.updateMany({
      where: { scooterId: scooter.id },
      data: { lastErrorMessage: message },
    });
    await this.automationService.recordLog(
      scooter.id,
      null,
      AutomationEventType.API_CONNECTION_FAILURE,
      LogLevel.ERROR,
      `API monitoring failure: ${message}`,
    );
    await this.notificationsService.send({
      userId: scooter.userId,
      eventType: NotificationEventType.MONITORING_UNAVAILABLE,
      title: 'Battery Monitoring Unavailable',
      body: `Unable to reach ${scooter.name} telemetry (${message}).`,
      dedupeKey: `poll_unavailable:${scooter.id}:${hourBucket}`,
    });
  }
}
