import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { IntegrationAuthStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  ATHER_PROVIDER,
  AtherProvider,
  ConnectionTestResult,
} from './interfaces/ather-provider.interface';

export interface IntegrationStatusView {
  scooterId: string;
  scooterName: string;
  providerType: string;
  providerName: string;
  isMock: boolean;
  authStatus: IntegrationAuthStatus;
  hasStoredCredentials: boolean;
  lastSuccessSyncAt: Date | null;
  lastErrorMessage: string | null;
}

@Injectable()
export class AtherIntegrationService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ATHER_PROVIDER) private readonly provider: AtherProvider,
  ) {}

  getProvider(): AtherProvider {
    return this.provider;
  }

  async getPrimaryScooterForUser(userId: string) {
    const scooter = await this.prisma.scooter.findFirst({
      where: { userId },
      include: {
        integration: true,
        chargingSettings: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    if (!scooter) {
      throw new NotFoundException('No scooter registered for this user');
    }
    return scooter;
  }

  async getIntegrationStatus(userId: string): Promise<IntegrationStatusView> {
    const scooter = await this.getPrimaryScooterForUser(userId);
    const integration = scooter.integration;

    return {
      scooterId: scooter.id,
      scooterName: scooter.name,
      providerType: integration?.providerType ?? 'MOCK',
      providerName: this.provider.providerName,
      isMock: this.provider.isMock,
      authStatus: integration?.authStatus ?? IntegrationAuthStatus.MOCK_ACTIVE,
      hasStoredCredentials: Boolean(integration?.encryptedCredentials),
      lastSuccessSyncAt: integration?.lastSuccessSyncAt ?? null,
      lastErrorMessage: integration?.lastErrorMessage ?? null,
    };
  }

  async testConnection(userId: string): Promise<ConnectionTestResult> {
    const scooter = await this.getPrimaryScooterForUser(userId);
    const result = await this.provider.testConnection(scooter.externalVehicleId);

    const nextAuthStatus = result.authValid
      ? result.connected
        ? this.provider.isMock
          ? IntegrationAuthStatus.MOCK_ACTIVE
          : IntegrationAuthStatus.CONNECTED
        : IntegrationAuthStatus.ERROR
      : IntegrationAuthStatus.EXPIRED;

    await this.prisma.scooterIntegration.updateMany({
      where: { scooterId: scooter.id },
      data: {
        authStatus: nextAuthStatus,
        lastSuccessSyncAt: result.connected ? result.checkedAt : undefined,
        lastErrorMessage: result.connected ? null : result.message,
      },
    });

    await this.prisma.scooter.update({
      where: { id: scooter.id },
      data: {
        isConnected: result.connected,
        lastSyncedAt: result.connected ? result.checkedAt : undefined,
      },
    });

    return result;
  }

  async disconnectIntegration(userId: string): Promise<IntegrationStatusView> {
    const scooter = await this.getPrimaryScooterForUser(userId);

    await this.prisma.scooterIntegration.updateMany({
      where: { scooterId: scooter.id },
      data: {
        authStatus: IntegrationAuthStatus.DISCONNECTED,
        encryptedCredentials: null,
        tokenExpiresAt: null,
        lastErrorMessage: 'Disconnected by user',
      },
    });

    await this.prisma.scooter.update({
      where: { id: scooter.id },
      data: {
        isConnected: false,
      },
    });

    return this.getIntegrationStatus(userId);
  }
}
