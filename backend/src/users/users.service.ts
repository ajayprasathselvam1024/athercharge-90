import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ChargingState, IntegrationAuthStatus, IntegrationProvider, User } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async createUserWithDefaultScooter(params: {
    email: string;
    passwordHash: string;
    displayName: string;
  }): Promise<User> {
    const normalizedEmail = params.email.toLowerCase().trim();
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash: params.passwordHash,
          displayName: params.displayName.trim(),
          isActive: true,
        },
      });

      const scooter = await tx.scooter.create({
        data: {
          userId: user.id,
          externalVehicleId: `mock-rizta-z-${user.id.slice(0, 8)}`,
          name: 'Ather Rizta Z',
          model: 'Rizta Z 3.7 kWh',
          isConnected: true,
          lastBatteryPercent: 67,
          lastChargingState: ChargingState.CHARGING,
          lastSyncedAt: new Date(),
        },
      });

      await tx.scooterIntegration.create({
        data: {
          scooterId: scooter.id,
          providerType: IntegrationProvider.MOCK,
          authStatus: IntegrationAuthStatus.MOCK_ACTIVE,
          lastSuccessSyncAt: new Date(),
        },
      });

      await tx.chargingSettings.create({
        data: {
          scooterId: scooter.id,
          targetPercent: 90,
          autoCutoffEnabled: true,
          notificationsEnabled: true,
          notifyOnStart: true,
          notifyOnThreshold: true,
          notifyOnStopVerified: true,
          notifyOnFailure: true,
          confirmManualActions: true,
        },
      });

      return user;
    });
  }

  async updateApnsDeviceToken(userId: string, apnsDeviceToken: string | null): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { apnsDeviceToken },
    });
  }
}
