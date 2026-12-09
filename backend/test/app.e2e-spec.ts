import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { ChargingState, IntegrationAuthStatus, IntegrationProvider } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { GlobalHttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { ResponseEnvelopeInterceptor } from '../src/common/interceptors/response-envelope.interceptor';
import { PrismaService } from '../src/prisma/prisma.service';

describe('AtherCharge 90 API (e2e)', () => {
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
    sessions: [] as any[],
    commands: [] as any[],
    logs: [] as any[],
    notifications: [] as any[],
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
      update: jest.fn(() => Promise.resolve({})),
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
      findMany: jest.fn(() => Promise.resolve([])),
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
    chargingSession: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn(() => Promise.resolve(state.sessions)),
      count: jest.fn(() => Promise.resolve(state.sessions.length)),
    },
    remoteCommand: {
      create: jest.fn(({ data }: { data: any }) => {
        const c = { id: `cmd-${state.commands.length + 1}`, ...data };
        state.commands.push(c);
        return Promise.resolve(c);
      }),
      update: jest.fn(({ where, data }: { where: { id: string }; data: any }) => {
        const found = state.commands.find((c) => c.id === where.id);
        if (found) Object.assign(found, data);
        return Promise.resolve(found);
      }),
    },
    chargingAutomationLog: {
      create: jest.fn(({ data }: { data: any }) => {
        const l = { id: `log-${state.logs.length + 1}`, ...data };
        state.logs.push(l);
        return Promise.resolve(l);
      }),
      findMany: jest.fn(() => Promise.resolve(state.logs)),
      count: jest.fn(() => Promise.resolve(state.logs.length)),
    },
    notificationLog: {
      findMany: jest.fn(() => Promise.resolve(state.notifications)),
      count: jest.fn(() => Promise.resolve(state.notifications.length)),
    },
  };

  beforeAll(async () => {
    process.env.SKIP_DB_CONNECT_ON_BOOT = 'true';
    process.env.DISABLE_SCHEDULER = 'true';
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

  it('GET /api/health returns public health and scheduler status', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.providerMode).toBe('mock');
    expect(res.body.data.scheduler.pollIntervalSec).toBe(30);
  });

  it('protects /api/scooter when unauthenticated', async () => {
    await request(app.getHttpServer()).get('/api/scooter').expect(401);
  });

  it('exercises full authenticated REST flow including manual stop/start, history, logs, and notifications', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'owner@athercharge90.local', password: 'AtherRiztaZ!90' })
      .expect(200);

    const accessToken = loginRes.body.data.accessToken as string;

    const stopRes = await request(app.getHttpServer())
      .post('/api/charging/stop')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(stopRes.body.data.verifiedStopped).toBe(true);
    expect(stopRes.body.data.isCharging).toBe(false);

    const startRes = await request(app.getHttpServer())
      .post('/api/charging/start')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(startRes.body.data.isCharging).toBe(true);

    const logsRes = await request(app.getHttpServer())
      .get('/api/charging/automation-logs')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(logsRes.body.data.items.length).toBeGreaterThanOrEqual(2);

    const historyRes = await request(app.getHttpServer())
      .get('/api/charging/history')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(Array.isArray(historyRes.body.data.items)).toBe(true);

    const notifRes = await request(app.getHttpServer())
      .get('/api/notifications')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(Array.isArray(notifRes.body.data.items)).toBe(true);
  });
});
