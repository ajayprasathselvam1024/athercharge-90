import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { ChargingState, IntegrationAuthStatus, IntegrationProvider } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { GlobalHttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { ResponseEnvelopeInterceptor } from '../src/common/interceptors/response-envelope.interceptor';
import { PrismaService } from '../src/prisma/prisma.service';

describe('AtherCharge 90 Foundation (e2e)', () => {
  let app: INestApplication;
  let passwordHash: string;

  const state = {
    user: {
      id: 'user-e2e-1',
      email: 'owner@athercharge90.local',
      passwordHash: '',
      displayName: 'Ajay Prasath',
      apnsDeviceToken: null as string | null,
      isActive: true,
    },
    scooter: {
      id: 'scooter-e2e-1',
      userId: 'user-e2e-1',
      externalVehicleId: 'mock-rizta-z-001',
      name: 'Ather Rizta Z',
      model: 'Rizta Z 3.7 kWh',
      registrationNumber: 'TN-01-EV-0090',
      isConnected: true,
      lastBatteryPercent: 67,
      lastChargingState: ChargingState.CHARGING,
      lastSyncedAt: new Date(),
    },
    settings: {
      id: 'settings-e2e-1',
      scooterId: 'scooter-e2e-1',
      targetPercent: 90,
      autoCutoffEnabled: true,
      notificationsEnabled: true,
      notifyOnStart: true,
      notifyOnThreshold: true,
      notifyOnStopVerified: true,
      notifyOnFailure: true,
      confirmManualActions: true,
    },
    integration: {
      id: 'int-e2e-1',
      scooterId: 'scooter-e2e-1',
      providerType: IntegrationProvider.MOCK,
      authStatus: IntegrationAuthStatus.MOCK_ACTIVE,
      encryptedCredentials: null as string | null,
      tokenExpiresAt: null as Date | null,
      lastSuccessSyncAt: new Date(),
      lastErrorMessage: null as string | null,
    },
    refreshTokens: new Map<string, any>(),
  };

  const mockPrisma = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
    user: {
      findUnique: jest.fn(({ where }: { where: { email?: string; id?: string } }) => {
        if (where.email === state.user.email || where.id === state.user.id) {
          return Promise.resolve({ ...state.user });
        }
        return Promise.resolve(null);
      }),
    },
    refreshToken: {
      create: jest.fn(({ data }: { data: any }) => {
        const record = { id: `rt-${state.refreshTokens.size + 1}`, ...data, revokedAt: null };
        state.refreshTokens.set(data.tokenHash, record);
        return Promise.resolve(record);
      }),
      findUnique: jest.fn(({ where }: { where: { tokenHash: string } }) => {
        const record = state.refreshTokens.get(where.tokenHash);
        return Promise.resolve(record ? { ...record, user: state.user } : null);
      }),
      update: jest.fn(({ where, data }: { where: { id: string }; data: any }) => {
        for (const [k, v] of state.refreshTokens.entries()) {
          if (v.id === where.id) {
            state.refreshTokens.set(k, { ...v, ...data });
          }
        }
        return Promise.resolve({});
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    scooter: {
      findFirst: jest.fn(() =>
        Promise.resolve({
          ...state.scooter,
          chargingSettings: { ...state.settings },
          integration: { ...state.integration },
          chargingSessions: [],
        }),
      ),
      update: jest.fn(({ data }: { data: any }) => {
        Object.assign(state.scooter, data);
        return Promise.resolve({ ...state.scooter });
      }),
    },
    scooterIntegration: {
      updateMany: jest.fn(({ data }: { data: any }) => {
        Object.assign(state.integration, data);
        return Promise.resolve({ count: 1 });
      }),
    },
    chargingSettings: {
      update: jest.fn(({ data }: { data: any }) => {
        Object.assign(state.settings, data);
        return Promise.resolve({ ...state.settings });
      }),
    },
    batteryReading: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };

  beforeAll(async () => {
    process.env.SKIP_DB_CONNECT_ON_BOOT = 'true';
    passwordHash = await bcrypt.hash('AtherRiztaZ!90', 4);
    state.user.passwordHash = passwordHash;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns public health payload in standard envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.providerMode).toBe('mock');
    expect(res.body.data.realCutoffEnabled).toBe(false);
  });

  it('protects /api/scooter when unauthenticated', async () => {
    await request(app.getHttpServer()).get('/api/scooter').expect(401);
  });

  it('logs in, queries scooter/battery/integration, and validates settings limits', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'owner@athercharge90.local', password: 'AtherRiztaZ!90' })
      .expect(200);

    const accessToken = loginRes.body.data.accessToken as string;
    expect(accessToken).toBeTruthy();

    const scooterRes = await request(app.getHttpServer())
      .get('/api/scooter')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(scooterRes.body.data.name).toBe('Ather Rizta Z');
    expect(scooterRes.body.data.targetPercent).toBe(90);

    const batteryRes = await request(app.getHttpServer())
      .get('/api/scooter/battery')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(batteryRes.body.data.batteryPercent).toBe(67);
    expect(batteryRes.body.data.isStale).toBe(false);

    const testIntRes = await request(app.getHttpServer())
      .post('/api/integration/test')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(testIntRes.body.data.connected).toBe(true);

    // Reject invalid targetPercent (e.g. 77)
    await request(app.getHttpServer())
      .patch('/api/charging/settings')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ targetPercent: 77 })
      .expect(400);

    // Accept valid targetPercent (85)
    const patchRes = await request(app.getHttpServer())
      .patch('/api/charging/settings')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ targetPercent: 85 })
      .expect(200);
    expect(patchRes.body.data.targetPercent).toBe(85);
  });
});
