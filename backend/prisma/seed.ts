import { PrismaClient, ChargingState, IntegrationAuthStatus, IntegrationProvider } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const ownerEmail = process.env.SEED_OWNER_EMAIL || 'owner@athercharge90.local';
  const ownerPassword = process.env.SEED_OWNER_PASSWORD || 'AtherRiztaZ!90';
  const passwordHash = await bcrypt.hash(ownerPassword, 12);

  const user = await prisma.user.upsert({
    where: { email: ownerEmail },
    update: { displayName: 'Ajay Prasath' },
    create: {
      email: ownerEmail,
      passwordHash,
      displayName: 'Ajay Prasath',
      isActive: true,
    },
  });

  const scooter = await prisma.scooter.upsert({
    where: {
      userId_externalVehicleId: {
        userId: user.id,
        externalVehicleId: 'mock-rizta-z-001',
      },
    },
    update: {},
    create: {
      userId: user.id,
      externalVehicleId: 'mock-rizta-z-001',
      name: 'Ather Rizta Z',
      model: 'Rizta Z 3.7 kWh',
      registrationNumber: 'TN-01-EV-0090',
      isConnected: true,
      lastBatteryPercent: 67,
      lastChargingState: ChargingState.CHARGING,
      lastSyncedAt: new Date(),
    },
  });

  await prisma.scooterIntegration.upsert({
    where: { scooterId: scooter.id },
    update: {},
    create: {
      scooterId: scooter.id,
      providerType: IntegrationProvider.MOCK,
      authStatus: IntegrationAuthStatus.MOCK_ACTIVE,
      lastSuccessSyncAt: new Date(),
    },
  });

  await prisma.chargingSettings.upsert({
    where: { scooterId: scooter.id },
    update: {},
    create: {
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

  console.log('Seeded AtherCharge 90 owner and Ather Rizta Z:', {
    userId: user.id,
    email: user.email,
    scooterId: scooter.id,
    scooterName: scooter.name,
  });
}

main()
  .catch((error) => {
    console.error('Failed to seed database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
