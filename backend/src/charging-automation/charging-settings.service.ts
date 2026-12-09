import { Injectable, NotFoundException } from '@nestjs/common';
import { ChargingSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateChargingSettingsDto } from './dto/update-charging-settings.dto';

@Injectable()
export class ChargingSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettingsForUser(userId: string): Promise<ChargingSettings> {
    const scooter = await this.prisma.scooter.findFirst({
      where: { userId },
      include: { chargingSettings: true },
      orderBy: { createdAt: 'asc' },
    });

    if (!scooter) {
      throw new NotFoundException('Scooter not found for user');
    }

    if (scooter.chargingSettings) {
      return scooter.chargingSettings;
    }

    return this.prisma.chargingSettings.create({
      data: {
        scooterId: scooter.id,
        targetPercent: 90,
        autoCutoffEnabled: true,
      },
    });
  }

  async updateSettingsForUser(
    userId: string,
    dto: UpdateChargingSettingsDto,
  ): Promise<ChargingSettings> {
    const existing = await this.getSettingsForUser(userId);
    return this.prisma.chargingSettings.update({
      where: { id: existing.id },
      data: {
        ...(dto.targetPercent !== undefined ? { targetPercent: dto.targetPercent } : {}),
        ...(dto.autoCutoffEnabled !== undefined
          ? { autoCutoffEnabled: dto.autoCutoffEnabled }
          : {}),
        ...(dto.notificationsEnabled !== undefined
          ? { notificationsEnabled: dto.notificationsEnabled }
          : {}),
        ...(dto.notifyOnStart !== undefined ? { notifyOnStart: dto.notifyOnStart } : {}),
        ...(dto.notifyOnThreshold !== undefined
          ? { notifyOnThreshold: dto.notifyOnThreshold }
          : {}),
        ...(dto.notifyOnStopVerified !== undefined
          ? { notifyOnStopVerified: dto.notifyOnStopVerified }
          : {}),
        ...(dto.notifyOnFailure !== undefined ? { notifyOnFailure: dto.notifyOnFailure } : {}),
        ...(dto.confirmManualActions !== undefined
          ? { confirmManualActions: dto.confirmManualActions }
          : {}),
      },
    });
  }
}
