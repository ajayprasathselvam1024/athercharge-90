import { ConfigService } from '@nestjs/config';
import { AutomationEventType, NotificationEventType, SessionStatus, StopReason } from '@prisma/client';
import { MockAtherProvider } from '../ather-integration/providers/mock-ather.provider';
import { SchedulerService } from '../scheduler/scheduler.service';
import { BatteryMonitoringService } from './battery-monitoring.service';

describe('BatteryMonitoringService & SchedulerService', () => {
  let monitoringService: BatteryMonitoringService;
  let provider: MockAtherProvider;
  let automationService: { evaluateTelemetry: jest.Mock; recordLog: jest.Mock };
  let notifications: { send: jest.Mock };
  let prismaMock: any;
  let readings: any[];
  let sessions: any[];

  beforeEach(() => {
    provider = new MockAtherProvider();
    provider.resetAll();
    readings = [];
    sessions = [];

    automationService = {
      evaluateTelemetry: jest.fn().mockResolvedValue(undefined),
      recordLog: jest.fn().mockResolvedValue(undefined),
    };
    notifications = {
      send: jest.fn().mockResolvedValue({}),
    };

    const scooterRow = {
      id: 'scooter-1',
      userId: 'user-1',
      externalVehicleId: 'mock-rizta-z-001',
      name: 'Ather Rizta Z',
      chargingSettings: { targetPercent: 90, autoCutoffEnabled: true },
      integration: { authStatus: 'MOCK_ACTIVE' },
    };

    prismaMock = {
      scooter: {
        findMany: jest.fn().mockResolvedValue([scooterRow]),
        findUnique: jest.fn().mockResolvedValue(scooterRow),
        update: jest.fn().mockResolvedValue(scooterRow),
      },
      scooterIntegration: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      batteryReading: {
        findFirst: jest.fn(() =>
          Promise.resolve(readings.length ? readings[readings.length - 1] : null),
        ),
        create: jest.fn(({ data }: any) => {
          const row = { id: `br-${readings.length + 1}`, receivedAt: new Date(), ...data };
          readings.push(row);
          return Promise.resolve(row);
        }),
      },
      chargingSession: {
        findMany: jest.fn(() =>
          Promise.resolve(
            sessions.filter((s) => s.status === SessionStatus.CUTOFF_IN_PROGRESS),
          ),
        ),
        update: jest.fn(({ where, data }: any) => {
          const target = sessions.find((s) => s.id === where.id);
          if (target) Object.assign(target, data);
          return Promise.resolve(target);
        }),
      },
    };

    const configService = {
      get: jest.fn((key: string) => {
        if (key === 'ather.staleReadingThresholdSec') return 180;
        if (key === 'monitoring.pollIntervalSec') return 30;
        return undefined;
      }),
    } as unknown as ConfigService;

    monitoringService = new BatteryMonitoringService(
      prismaMock,
      configService,
      automationService as never,
      notifications as never,
      provider,
    );
  });

  it('avoids redundant DB writes when reading has not changed within heartbeat window', async () => {
    await monitoringService.pollSingleScooter('scooter-1');
    await monitoringService.pollSingleScooter('scooter-1');

    expect(readings).toHaveLength(1);
    expect(automationService.evaluateTelemetry).toHaveBeenCalledTimes(2);
  });

  it('flags stale timestamps older than configured threshold', async () => {
    provider.setMockState('mock-rizta-z-001', {
      batteryPercent: 92,
      faultMode: 'STALE_TIMESTAMP',
      timestamp: new Date(Date.now() - 300_000),
    });

    await monitoringService.pollSingleScooter('scooter-1');

    expect(readings[0].isStale).toBe(true);
    expect(automationService.evaluateTelemetry).toHaveBeenCalledWith(
      expect.objectContaining({ isStale: true }),
    );
  });

  it('handles network timeout gracefully and notifies monitoring unavailable', async () => {
    provider.setMockState('mock-rizta-z-001', { faultMode: 'NETWORK_TIMEOUT' });

    await monitoringService.pollSingleScooter('scooter-1');

    expect(automationService.recordLog).toHaveBeenCalledWith(
      'scooter-1',
      null,
      AutomationEventType.API_CONNECTION_FAILURE,
      'ERROR',
      expect.stringContaining('timed out'),
    );
    expect(notifications.send).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: NotificationEventType.MONITORING_UNAVAILABLE,
      }),
    );
  });

  it('recovers interrupted CUTOFF_IN_PROGRESS sessions cleanly on backend restart', async () => {
    sessions.push(
      {
        id: 'sess-verified',
        scooterId: 'scooter-1',
        status: SessionStatus.CUTOFF_IN_PROGRESS,
        remoteCommands: [{ status: 'VERIFIED_SUCCESS', verifiedAt: new Date() }],
      },
      {
        id: 'sess-interrupted',
        scooterId: 'scooter-1',
        status: SessionStatus.CUTOFF_IN_PROGRESS,
        remoteCommands: [{ status: 'SENT' }],
      },
    );

    await monitoringService.recoverOnStartup();

    expect(sessions[0].status).toBe(SessionStatus.COMPLETED);
    expect(sessions[0].stopReason).toBe(StopReason.AUTO_CUTOFF);
    expect(sessions[1].status).toBe(SessionStatus.FAILED);
  });

  it('prevents overlapping scheduler runs', async () => {
    let releaseFirst!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const slowMonitor = {
      pollAllScooters: jest.fn(() => gate),
    };

    const scheduler = new SchedulerService(
      { get: jest.fn(() => 30) } as unknown as ConfigService,
      { doesExist: jest.fn(() => false), addInterval: jest.fn() } as never,
      slowMonitor as never,
    );

    const firstRun = scheduler.runTick();
    const overlappingRun = await scheduler.runTick();
    expect(overlappingRun).toBe(false);

    releaseFirst();
    const firstResult = await firstRun;
    expect(firstResult).toBe(true);
    expect(slowMonitor.pollAllScooters).toHaveBeenCalledTimes(1);
  });
});
