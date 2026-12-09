import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChargingState, SessionStatus } from '@prisma/client';
import {
  ATHER_PROVIDER,
  AtherProvider,
} from '../ather-integration/interfaces/ather-provider.interface';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ScooterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(ATHER_PROVIDER) private readonly provider: AtherProvider,
  ) {}

  async getScooterSummary(userId: string) {
    const scooter = await this.prisma.scooter.findFirst({
      where: { userId },
      include: {
        chargingSettings: true,
        integration: {
          select: {
            providerType: true,
            authStatus: true,
            lastSuccessSyncAt: true,
            lastErrorMessage: true,
          },
        },
        chargingSessions: {
          where: { status: { in: [SessionStatus.ACTIVE, SessionStatus.CUTOFF_IN_PROGRESS] } },
          orderBy: { startedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (!scooter) {
      throw new NotFoundException('Scooter not found for user');
    }

    const activeSession = scooter.chargingSessions[0] ?? null;

    return {
      id: scooter.id,
      name: scooter.name,
      model: scooter.model,
      registrationNumber: scooter.registrationNumber,
      isConnected: scooter.isConnected,
      batteryPercent: scooter.lastBatteryPercent,
      chargingState: scooter.lastChargingState,
      lastSyncedAt: scooter.lastSyncedAt,
      targetPercent: scooter.chargingSettings?.targetPercent ?? 90,
      autoCutoffEnabled: scooter.chargingSettings?.autoCutoffEnabled ?? true,
      integration: scooter.integration,
      activeSession,
      providerMode: this.provider.isMock ? 'mock' : 'experimental_cerberus',
    };
  }

  async getBatteryReading(userId: string) {
    const scooter = await this.prisma.scooter.findFirst({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    if (!scooter) {
      throw new NotFoundException('Scooter not found for user');
    }

    const staleThresholdSec =
      this.configService.get<number>('ather.staleReadingThresholdSec') ?? 180;

    try {
      const live = await this.provider.getBatteryStatus(scooter.externalVehicleId);
      const ageSeconds = Math.max(
        0,
        Math.floor((Date.now() - live.timestamp.getTime()) / 1000),
      );
      const isStale = ageSeconds > staleThresholdSec;

      await this.prisma.scooter.update({
        where: { id: scooter.id },
        data: {
          lastBatteryPercent: live.batteryPercent,
          isConnected: live.isConnected,
          lastSyncedAt: live.timestamp,
        },
      });

      return {
        scooterId: scooter.id,
        batteryPercent: live.batteryPercent,
        estimatedRangeKm: live.estimatedRangeKm,
        isConnected: live.isConnected,
        sourceTimestamp: live.timestamp,
        ageSeconds,
        isStale,
        providerName: live.providerName,
      };
    } catch {
      const latest = await this.prisma.batteryReading.findFirst({
        where: { scooterId: scooter.id },
        orderBy: { receivedAt: 'desc' },
      });

      const fallbackTimestamp = latest?.sourceTimestamp ?? scooter.lastSyncedAt;
      const ageSeconds = fallbackTimestamp
        ? Math.max(0, Math.floor((Date.now() - fallbackTimestamp.getTime()) / 1000))
        : null;

      return {
        scooterId: scooter.id,
        batteryPercent: latest?.batteryPercent ?? scooter.lastBatteryPercent ?? 0,
        estimatedRangeKm: latest?.estimatedRangeKm ? Number(latest.estimatedRangeKm) : null,
        isConnected: false,
        sourceTimestamp: fallbackTimestamp,
        ageSeconds,
        isStale: true,
        providerName: this.provider.providerName,
      };
    }
  }

  async getChargingStatus(userId: string) {
    const scooter = await this.prisma.scooter.findFirst({
      where: { userId },
      include: {
        chargingSettings: true,
        chargingSessions: {
          where: { status: { in: [SessionStatus.ACTIVE, SessionStatus.CUTOFF_IN_PROGRESS] } },
          orderBy: { startedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (!scooter) {
      throw new NotFoundException('Scooter not found for user');
    }

    const staleThresholdSec =
      this.configService.get<number>('ather.staleReadingThresholdSec') ?? 180;

    try {
      const live = await this.provider.getChargingStatus(scooter.externalVehicleId);
      const ageSeconds = Math.max(
        0,
        Math.floor((Date.now() - live.timestamp.getTime()) / 1000),
      );
      const isStale = ageSeconds > staleThresholdSec;

      await this.prisma.scooter.update({
        where: { id: scooter.id },
        data: {
          lastChargingState: live.chargingState,
          isConnected: live.isConnected,
          lastSyncedAt: live.timestamp,
        },
      });

      return {
        scooterId: scooter.id,
        isCharging: live.isCharging,
        chargerConnected: live.chargerConnected,
        chargingState: live.chargingState,
        isConnected: live.isConnected,
        sourceTimestamp: live.timestamp,
        ageSeconds,
        isStale,
        targetPercent: scooter.chargingSettings?.targetPercent ?? 90,
        autoCutoffEnabled: scooter.chargingSettings?.autoCutoffEnabled ?? true,
        activeSession: scooter.chargingSessions[0] ?? null,
      };
    } catch {
      return {
        scooterId: scooter.id,
        isCharging: scooter.lastChargingState === ChargingState.CHARGING,
        chargerConnected: scooter.lastChargingState === ChargingState.CHARGING,
        chargingState: scooter.lastChargingState,
        isConnected: false,
        sourceTimestamp: scooter.lastSyncedAt,
        ageSeconds: null,
        isStale: true,
        targetPercent: scooter.chargingSettings?.targetPercent ?? 90,
        autoCutoffEnabled: scooter.chargingSettings?.autoCutoffEnabled ?? true,
        activeSession: scooter.chargingSessions[0] ?? null,
      };
    }
  }
}
