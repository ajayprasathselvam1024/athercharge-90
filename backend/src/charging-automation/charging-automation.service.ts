import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AutomationEventType,
  ChargingSettings,
  ChargingState,
  CommandStatus,
  CommandTrigger,
  CommandType,
  IntegrationAuthStatus,
  LogLevel,
  NotificationEventType,
  Prisma,
  Scooter,
  SessionStatus,
  StopReason,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { AtherProviderError } from '../ather-integration/errors/ather-provider.error';
import {
  ATHER_PROVIDER,
  AtherProvider,
} from '../ather-integration/interfaces/ather-provider.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export interface TelemetryEvaluationInput {
  scooter: Scooter & { chargingSettings: ChargingSettings | null };
  batteryPercent: number;
  isCharging: boolean;
  chargerConnected: boolean;
  chargingState: ChargingState;
  isConnected: boolean;
  sourceTimestamp: Date;
  isStale: boolean;
}

@Injectable()
export class ChargingAutomationService {
  private readonly logger = new Logger(ChargingAutomationService.name);
  private readonly scooterEvaluationQueues = new Map<string, Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    @Inject(ATHER_PROVIDER) private readonly provider: AtherProvider,
  ) {}

  async evaluateTelemetry(input: TelemetryEvaluationInput): Promise<void> {
    const scooterId = input.scooter.id;
    const previous = this.scooterEvaluationQueues.get(scooterId) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => this.evaluateTelemetrySerialized(input));

    this.scooterEvaluationQueues.set(scooterId, next);
    try {
      await next;
    } finally {
      if (this.scooterEvaluationQueues.get(scooterId) === next) {
        this.scooterEvaluationQueues.delete(scooterId);
      }
    }
  }

  private async evaluateTelemetrySerialized(input: TelemetryEvaluationInput): Promise<void> {
    const { scooter, batteryPercent, isCharging, isConnected, isStale } = input;
    const settings = scooter.chargingSettings;
    const targetPercent = settings?.targetPercent ?? 90;
    const autoCutoffEnabled = settings?.autoCutoffEnabled ?? true;

    const openSession = await this.prisma.chargingSession.findFirst({
      where: {
        scooterId: scooter.id,
        status: { in: [SessionStatus.ACTIVE, SessionStatus.CUTOFF_IN_PROGRESS] },
      },
      orderBy: { startedAt: 'desc' },
    });

    if (!Number.isFinite(batteryPercent) || batteryPercent < 0 || batteryPercent > 100) {
      await this.recordLog(
        scooter.id,
        openSession?.id ?? null,
        AutomationEventType.API_CONNECTION_FAILURE,
        LogLevel.ERROR,
        `Rejected invalid battery reading: ${batteryPercent}`,
        { batteryPercent },
      );
      return;
    }

    if (!isConnected) {
      await this.recordLog(
        scooter.id,
        openSession?.id ?? null,
        AutomationEventType.API_CONNECTION_FAILURE,
        LogLevel.WARN,
        'Scooter is disconnected; skipping automatic cutoff evaluation',
      );
      if (settings?.notificationsEnabled !== false) {
        await this.notificationsService.send({
          userId: scooter.userId,
          sessionId: openSession?.id ?? null,
          eventType: NotificationEventType.SCOOTER_DISCONNECTED,
          title: 'Scooter Disconnected',
          body: `${scooter.name} is offline or unreachable. Monitoring paused until connection resumes.`,
          dedupeKey: `disconnected:${openSession?.id ?? scooter.id}:${new Date().toISOString().slice(0, 13)}`,
        });
      }
      return;
    }

    if (isStale) {
      await this.recordLog(
        scooter.id,
        openSession?.id ?? null,
        AutomationEventType.STALE_READING_SKIPPED,
        LogLevel.WARN,
        `Skipped stale battery reading (${batteryPercent}%) from ${input.sourceTimestamp.toISOString()}`,
        { batteryPercent, sourceTimestamp: input.sourceTimestamp.toISOString() },
      );
      if (settings?.notificationsEnabled !== false) {
        await this.notificationsService.send({
          userId: scooter.userId,
          sessionId: openSession?.id ?? null,
          eventType: NotificationEventType.STALE_READING,
          title: 'Stale Battery Reading',
          body: `Latest telemetry for ${scooter.name} is stale. Automatic cutoff will not run on outdated data.`,
          dedupeKey: `stale:${openSession?.id ?? scooter.id}:${new Date().toISOString().slice(0, 13)}`,
        });
      }
      return;
    }

    if (!isCharging) {
      if (openSession && openSession.status === SessionStatus.ACTIVE) {
        const endedAt = new Date();
        const durationSeconds = Math.max(
          0,
          Math.floor((endedAt.getTime() - openSession.startedAt.getTime()) / 1000),
        );
        await this.prisma.chargingSession.update({
          where: { id: openSession.id },
          data: {
            status: SessionStatus.COMPLETED,
            stopReason: batteryPercent >= 100 ? StopReason.FULL_CHARGE : StopReason.EXTERNAL_UNPLUG,
            finalBatteryPercent: batteryPercent,
            endedAt,
            durationSeconds,
          },
        });
      }
      return;
    }

    // Active charging: ensure an ACTIVE session exists
    let session = openSession;
    if (!session) {
      const latestEnded = await this.prisma.chargingSession.findFirst({
        where: {
          scooterId: scooter.id,
          endedAt: { not: null },
        },
        orderBy: { endedAt: 'desc' },
      });

      if (
        latestEnded?.endedAt &&
        input.sourceTimestamp.getTime() <= latestEnded.endedAt.getTime()
      ) {
        this.logger.debug(
          `Ignored charging reading predating last ended session ${latestEnded.id}`,
        );
        return;
      }

      session = await this.prisma.chargingSession.create({
        data: {
          scooterId: scooter.id,
          status: SessionStatus.ACTIVE,
          targetPercent,
          startBatteryPercent: batteryPercent,
          startedAt: new Date(),
        },
      });

      if (settings?.notificationsEnabled !== false && settings?.notifyOnStart !== false) {
        await this.notificationsService.send({
          userId: scooter.userId,
          sessionId: session.id,
          eventType: NotificationEventType.CHARGING_STARTED,
          title: 'Charging Started',
          body: `${scooter.name} started charging at ${batteryPercent}%. Target cutoff is ${targetPercent}%.`,
          dedupeKey: `started:${session.id}`,
        });
      }
    }

    if (!autoCutoffEnabled) {
      return;
    }

    if (session.status !== SessionStatus.ACTIVE || session.cutoffCommandIssued) {
      return;
    }

    if (batteryPercent < targetPercent) {
      return;
    }

    // Threshold reached -> execute locked, idempotent, verified cutoff
    await this.executeAutomaticCutoff(scooter, settings, session.id, batteryPercent, targetPercent);
  }

  private async executeAutomaticCutoff(
    scooter: Scooter,
    settings: ChargingSettings | null,
    sessionId: string,
    batteryPercent: number,
    targetPercent: number,
  ): Promise<void> {
    await this.recordLog(
      scooter.id,
      sessionId,
      AutomationEventType.THRESHOLD_DETECTED,
      LogLevel.INFO,
      `Battery ${batteryPercent}% reached target threshold ${targetPercent}%`,
      { batteryPercent, targetPercent },
    );

    if (settings?.notificationsEnabled !== false && settings?.notifyOnThreshold !== false) {
      await this.notificationsService.send({
        userId: scooter.userId,
        sessionId,
        eventType: NotificationEventType.THRESHOLD_REACHED,
        title: 'Charging Target Reached',
        body: `${scooter.name} reached ${batteryPercent}% (target ${targetPercent}%). Preparing automatic stop.`,
        dedupeKey: `threshold:${sessionId}`,
      });
    }

    // Safety guard: never allow real hardware cutoff unless explicitly enabled
    if (!this.provider.isMock && !this.configService.get<boolean>('ather.enableRealCutoff')) {
      await this.recordLog(
        scooter.id,
        sessionId,
        AutomationEventType.COMMAND_FAILED,
        LogLevel.WARN,
        'Real scooter cutoff blocked because ATHER_ENABLE_REAL_CUTOFF is false',
      );
      return;
    }

    // Step 1: Acquire atomic session-level lock
    const lockResult = await this.prisma.chargingSession.updateMany({
      where: {
        id: sessionId,
        cutoffCommandIssued: false,
        status: SessionStatus.ACTIVE,
      },
      data: {
        cutoffCommandIssued: true,
        cutoffLockAcquiredAt: new Date(),
        status: SessionStatus.CUTOFF_IN_PROGRESS,
      },
    });

    if (lockResult.count === 0) {
      this.logger.warn(`Duplicate cutoff prevented by atomic lock on session ${sessionId}`);
      return;
    }

    // Step 2: Enforce RemoteCommand idempotency
    const idempotencyKey = `cutoff:${sessionId}`;
    const existingCommand = await this.prisma.remoteCommand.findUnique({
      where: { idempotencyKey },
    });
    if (existingCommand) {
      this.logger.warn(`Duplicate RemoteCommand prevented by idempotencyKey=${idempotencyKey}`);
      return;
    }

    const remoteCommand = await this.prisma.remoteCommand.create({
      data: {
        sessionId,
        scooterId: scooter.id,
        idempotencyKey,
        commandType: CommandType.STOP_CHARGING,
        triggerSource: CommandTrigger.AUTO_CUTOFF,
        status: CommandStatus.PENDING,
      },
    });

    await this.recordLog(
      scooter.id,
      sessionId,
      AutomationEventType.OFF_COMMAND_INITIATED,
      LogLevel.INFO,
      `Remote charging OFF command initiated (session ${sessionId})`,
      { remoteCommandId: remoteCommand.id, batteryPercent, targetPercent },
    );

    if (settings?.notificationsEnabled !== false) {
      await this.notificationsService.send({
        userId: scooter.userId,
        sessionId,
        eventType: NotificationEventType.OFF_COMMAND_INITIATED,
        title: 'Stopping Charging',
        body: `Sending remote charging OFF command to ${scooter.name} at ${batteryPercent}%.`,
        dedupeKey: `off_initiated:${sessionId}`,
      });
    }

    // Step 3: Dispatch STOP with controlled retries & backoff
    const maxRetries = Math.max(1, this.configService.get<number>('monitoring.maxRetries') ?? 3);
    const baseBackoffMs = this.configService.get<number>('monitoring.retryBackoffMs') ?? 2000;

    let ackRequestId: string | null = null;
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.prisma.remoteCommand.update({
          where: { id: remoteCommand.id },
          data: {
            status: CommandStatus.SENT,
            attemptCount: attempt,
            sentAt: new Date(),
          },
        });

        const ack = await this.provider.stopCharging(scooter.externalVehicleId);
        if (!ack.accepted) {
          throw new AtherProviderError('COMMAND_REJECTED', ack.message, true);
        }

        ackRequestId = ack.requestId;
        await this.prisma.remoteCommand.update({
          where: { id: remoteCommand.id },
          data: {
            status: CommandStatus.ACKNOWLEDGED,
            acknowledgedAt: ack.acknowledgedAt,
            providerRequestId: ack.requestId,
          },
        });

        await this.recordLog(
          scooter.id,
          sessionId,
          AutomationEventType.OFF_COMMAND_ACKNOWLEDGED,
          LogLevel.INFO,
          `Remote charging OFF command acknowledged (${ack.requestId})`,
          { attempt, requestId: ack.requestId },
        );
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        const isAuthExpired = err instanceof AtherProviderError && err.code === 'AUTH_EXPIRED';
        const isRetryable = err instanceof AtherProviderError ? err.retryable : true;

        if (isAuthExpired) {
          await this.handleAuthExpired(scooter, settings, sessionId, remoteCommand.id, err.message);
          return;
        }

        if (!isRetryable || attempt >= maxRetries) {
          break;
        }

        await this.recordLog(
          scooter.id,
          sessionId,
          AutomationEventType.RETRY_ATTEMPT,
          LogLevel.WARN,
          `Retrying STOP command (attempt ${attempt}/${maxRetries}): ${err instanceof Error ? err.message : 'Unknown error'}`,
        );

        const delayMs = baseBackoffMs * Math.pow(2, attempt - 1);
        await this.sleep(Math.min(delayMs, 5000));
      }
    }

    if (lastError !== null || !ackRequestId) {
      const errorMsg =
        lastError instanceof Error ? lastError.message : 'Failed to acknowledge OFF command';
      await this.markCutoffFailed(scooter, settings, sessionId, remoteCommand.id, errorMsg);
      return;
    }

    // Step 4: Independently verify charging has ACTUALLY stopped
    try {
      const verifiedStatus = await this.provider.getChargingStatus(scooter.externalVehicleId);
      if (verifiedStatus.isCharging) {
        await this.prisma.remoteCommand.update({
          where: { id: remoteCommand.id },
          data: {
            status: CommandStatus.VERIFICATION_FAILED,
            errorMessage: 'Command was acknowledged, but scooter still reports active charging.',
          },
        });
        await this.markCutoffFailed(
          scooter,
          settings,
          sessionId,
          remoteCommand.id,
          'OFF command acknowledged, but verification confirmed scooter is still charging.',
          true,
        );
        return;
      }

      const endedAt = new Date();
      const session = await this.prisma.chargingSession.findUnique({ where: { id: sessionId } });
      const durationSeconds = session
        ? Math.max(0, Math.floor((endedAt.getTime() - session.startedAt.getTime()) / 1000))
        : null;

      await this.prisma.remoteCommand.update({
        where: { id: remoteCommand.id },
        data: {
          status: CommandStatus.VERIFIED_SUCCESS,
          verifiedAt: endedAt,
        },
      });

      await this.prisma.chargingSession.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.COMPLETED,
          stopReason: StopReason.AUTO_CUTOFF,
          cutoffVerified: true,
          finalBatteryPercent: batteryPercent,
          endedAt,
          durationSeconds,
        },
      });

      await this.prisma.scooter.update({
        where: { id: scooter.id },
        data: {
          lastChargingState: verifiedStatus.chargingState,
          lastBatteryPercent: batteryPercent,
          lastSyncedAt: verifiedStatus.timestamp,
        },
      });

      await this.recordLog(
        scooter.id,
        sessionId,
        AutomationEventType.CHARGING_STOPPED_VERIFIED,
        LogLevel.INFO,
        `Verified charging stopped at ${batteryPercent}% (target ${targetPercent}%)`,
        { batteryPercent, targetPercent, requestId: ackRequestId },
      );

      if (settings?.notificationsEnabled !== false && settings?.notifyOnStopVerified !== false) {
        await this.notificationsService.send({
          userId: scooter.userId,
          sessionId,
          eventType: NotificationEventType.CHARGING_STOPPED_VERIFIED,
          title: 'Charging Completed',
          body: `Charging completed! Your ${scooter.name} has reached ${batteryPercent}%. Charging has been successfully stopped.`,
          dedupeKey: `stopped_verified:${sessionId}`,
        });
      }
    } catch (verifyErr) {
      const msg =
        verifyErr instanceof Error
          ? `Verification check failed: ${verifyErr.message}`
          : 'Verification check failed';
      await this.markCutoffFailed(scooter, settings, sessionId, remoteCommand.id, msg, true);
    }
  }

  async manualStartCharging(userId: string) {
    const scooter = await this.getScooterWithSettings(userId);
    const ack = await this.provider.startCharging(scooter.externalVehicleId);

    const command = await this.prisma.remoteCommand.create({
      data: {
        scooterId: scooter.id,
        idempotencyKey: `manual_start:${scooter.id}:${randomUUID()}`,
        commandType: CommandType.START_CHARGING,
        triggerSource: CommandTrigger.MANUAL_USER,
        status: ack.accepted ? CommandStatus.ACKNOWLEDGED : CommandStatus.FAILED,
        attemptCount: 1,
        providerRequestId: ack.requestId,
        sentAt: new Date(),
        acknowledgedAt: ack.acknowledgedAt,
      },
    });

    await this.recordLog(
      scooter.id,
      null,
      AutomationEventType.MANUAL_OVERRIDE,
      LogLevel.INFO,
      `Manual remote START charging triggered (${ack.requestId})`,
      { commandId: command.id },
    );

    const status = await this.provider.getChargingStatus(scooter.externalVehicleId);
    await this.prisma.scooter.update({
      where: { id: scooter.id },
      data: {
        lastChargingState: status.chargingState,
        isConnected: status.isConnected,
        lastSyncedAt: status.timestamp,
      },
    });

    return {
      commandId: command.id,
      accepted: ack.accepted,
      isCharging: status.isCharging,
      chargingState: status.chargingState,
      message: ack.message,
    };
  }

  async manualStopCharging(userId: string) {
    const scooter = await this.getScooterWithSettings(userId);
    const openSession = await this.prisma.chargingSession.findFirst({
      where: {
        scooterId: scooter.id,
        status: { in: [SessionStatus.ACTIVE, SessionStatus.CUTOFF_IN_PROGRESS] },
      },
      orderBy: { startedAt: 'desc' },
    });

    const command = await this.prisma.remoteCommand.create({
      data: {
        scooterId: scooter.id,
        sessionId: openSession?.id ?? null,
        idempotencyKey: `manual_stop:${scooter.id}:${randomUUID()}`,
        commandType: CommandType.STOP_CHARGING,
        triggerSource: CommandTrigger.MANUAL_USER,
        status: CommandStatus.SENT,
        attemptCount: 1,
        sentAt: new Date(),
      },
    });

    const ack = await this.provider.stopCharging(scooter.externalVehicleId);
    const verifiedStatus = await this.provider.getChargingStatus(scooter.externalVehicleId);
    const stopped = ack.accepted && !verifiedStatus.isCharging;

    await this.prisma.remoteCommand.update({
      where: { id: command.id },
      data: {
        status: stopped ? CommandStatus.VERIFIED_SUCCESS : CommandStatus.VERIFICATION_FAILED,
        providerRequestId: ack.requestId,
        acknowledgedAt: ack.acknowledgedAt,
        verifiedAt: stopped ? new Date() : null,
        errorMessage: stopped ? null : 'Manual STOP acknowledged but charging remained active',
      },
    });

    await this.recordLog(
      scooter.id,
      openSession?.id ?? null,
      AutomationEventType.MANUAL_OVERRIDE,
      stopped ? LogLevel.INFO : LogLevel.ERROR,
      stopped
        ? `Manual remote STOP charging verified (${ack.requestId})`
        : 'Manual STOP charging verification failed: scooter still charging',
      { commandId: command.id, verifiedStopped: stopped },
    );

    if (openSession && stopped) {
      const endedAt = new Date();
      await this.prisma.chargingSession.update({
        where: { id: openSession.id },
        data: {
          status: SessionStatus.MANUAL_STOPPED,
          stopReason: StopReason.MANUAL_APP,
          cutoffVerified: true,
          finalBatteryPercent: scooter.lastBatteryPercent,
          endedAt,
          durationSeconds: Math.max(
            0,
            Math.floor((endedAt.getTime() - openSession.startedAt.getTime()) / 1000),
          ),
        },
      });
    }

    await this.prisma.scooter.update({
      where: { id: scooter.id },
      data: {
        lastChargingState: verifiedStatus.chargingState,
        isConnected: verifiedStatus.isConnected,
        lastSyncedAt: verifiedStatus.timestamp,
      },
    });

    if (!stopped) {
      throw new ConflictException(
        'Stop command sent, but scooter still reports active charging.',
      );
    }

    return {
      commandId: command.id,
      accepted: ack.accepted,
      verifiedStopped: stopped,
      isCharging: verifiedStatus.isCharging,
      chargingState: verifiedStatus.chargingState,
      message: 'Charging stopped and verified.',
    };
  }

  private async getScooterWithSettings(userId: string) {
    const scooter = await this.prisma.scooter.findFirst({
      where: { userId },
      include: { chargingSettings: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!scooter) {
      throw new NotFoundException('Scooter not found for user');
    }
    if (!this.provider.isMock && !this.configService.get<boolean>('ather.enableRealCutoff')) {
      throw new BadRequestException(
        'Real scooter commands are disabled (ATHER_ENABLE_REAL_CUTOFF=false).',
      );
    }
    return scooter;
  }

  private async handleAuthExpired(
    scooter: Scooter,
    settings: ChargingSettings | null,
    sessionId: string,
    remoteCommandId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.scooterIntegration.updateMany({
      where: { scooterId: scooter.id },
      data: {
        authStatus: IntegrationAuthStatus.EXPIRED,
        lastErrorMessage: reason,
      },
    });

    await this.prisma.remoteCommand.update({
      where: { id: remoteCommandId },
      data: {
        status: CommandStatus.FAILED,
        errorMessage: reason,
      },
    });

    await this.prisma.chargingSession.update({
      where: { id: sessionId },
      data: {
        status: SessionStatus.FAILED,
        stopReason: StopReason.ERROR,
        cutoffVerified: false,
        endedAt: new Date(),
      },
    });

    await this.recordLog(
      scooter.id,
      sessionId,
      AutomationEventType.AUTH_EXPIRED,
      LogLevel.ERROR,
      `Authentication expired during cutoff: ${reason}`,
    );

    if (settings?.notificationsEnabled !== false && settings?.notifyOnFailure !== false) {
      await this.notificationsService.send({
        userId: scooter.userId,
        sessionId,
        eventType: NotificationEventType.AUTH_EXPIRED,
        title: 'Ather Authentication Expired',
        body: `Automatic cutoff could not run for ${scooter.name} because the integration authentication expired.`,
        dedupeKey: `auth_expired:${sessionId}`,
      });
    }
  }

  private async markCutoffFailed(
    scooter: Scooter,
    settings: ChargingSettings | null,
    sessionId: string,
    remoteCommandId: string,
    errorMessage: string,
    verificationFailure = false,
  ): Promise<void> {
    await this.prisma.remoteCommand.update({
      where: { id: remoteCommandId },
      data: {
        status: verificationFailure ? CommandStatus.VERIFICATION_FAILED : CommandStatus.FAILED,
        errorMessage,
      },
    });

    await this.prisma.chargingSession.update({
      where: { id: sessionId },
      data: {
        status: SessionStatus.FAILED,
        stopReason: StopReason.ERROR,
        cutoffVerified: false,
        endedAt: new Date(),
      },
    });

    await this.recordLog(
      scooter.id,
      sessionId,
      AutomationEventType.COMMAND_FAILED,
      LogLevel.ERROR,
      errorMessage,
      { verificationFailure },
    );

    if (settings?.notificationsEnabled !== false && settings?.notifyOnFailure !== false) {
      await this.notificationsService.send({
        userId: scooter.userId,
        sessionId,
        eventType: NotificationEventType.CUTOFF_FAILED,
        title: 'Automatic Cutoff Failed',
        body: `Failed to verify charging stop for ${scooter.name}: ${errorMessage}`,
        dedupeKey: `cutoff_failed:${sessionId}`,
      });
    }
  }

  async recordLog(
    scooterId: string,
    sessionId: string | null,
    eventType: AutomationEventType,
    level: LogLevel,
    message: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.chargingAutomationLog.create({
      data: {
        scooterId,
        sessionId,
        eventType,
        level,
        message: message.slice(0, 500),
        metadata: metadata ? (metadata as Prisma.InputJsonValue) : undefined,
      },
    });
  }

  protected async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
}
