import { ConfigService } from '@nestjs/config';
import {
  AutomationEventType,
  ChargingState,
  CommandStatus,
  NotificationEventType,
  SessionStatus,
  StopReason,
} from '@prisma/client';
import { MockAtherProvider } from '../ather-integration/providers/mock-ather.provider';
import { ChargingAutomationService } from './charging-automation.service';

describe('ChargingAutomationService (Cutoff Engine)', () => {
  let service: ChargingAutomationService;
  let provider: MockAtherProvider;
  let notifications: { send: jest.Mock };
  let config: { get: jest.Mock };

  let sessions: any[];
  let commands: any[];
  let logs: any[];
  let integrations: any[];

  let prismaMock: any;

  const baseScooter = (targetPercent = 90, autoCutoffEnabled = true) => ({
    id: 'scooter-1',
    userId: 'user-1',
    externalVehicleId: 'mock-rizta-z-001',
    name: 'Ather Rizta Z',
    model: 'Rizta Z 3.7 kWh',
    registrationNumber: 'TN-01-EV-0090',
    isConnected: true,
    lastBatteryPercent: 80,
    lastChargingState: ChargingState.CHARGING,
    lastSyncedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    chargingSettings: {
      id: 'settings-1',
      scooterId: 'scooter-1',
      targetPercent,
      autoCutoffEnabled,
      notificationsEnabled: true,
      notifyOnStart: true,
      notifyOnThreshold: true,
      notifyOnStopVerified: true,
      notifyOnFailure: true,
      confirmManualActions: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  beforeEach(() => {
    provider = new MockAtherProvider();
    provider.resetAll();
    sessions = [];
    commands = [];
    logs = [];
    integrations = [{ scooterId: 'scooter-1', authStatus: 'MOCK_ACTIVE' }];

    notifications = {
      send: jest.fn().mockResolvedValue({ id: 'notif-1' }),
    };
    config = {
      get: jest.fn((key: string) => {
        const map: Record<string, unknown> = {
          'ather.enableRealCutoff': false,
          'monitoring.maxRetries': 2,
          'monitoring.retryBackoffMs': 1,
        };
        return map[key];
      }),
    };

    prismaMock = {
      chargingSession: {
        findFirst: jest.fn(({ where }: any) => {
          if (where.status?.in) {
            const found = sessions.find(
              (s) =>
                s.scooterId === where.scooterId &&
                where.status.in.includes(s.status),
            );
            return Promise.resolve(found ?? null);
          }
          if (where.endedAt?.not === null) {
            const ended = [...sessions]
              .filter((s) => s.scooterId === where.scooterId && s.endedAt)
              .sort((a, b) => b.endedAt.getTime() - a.endedAt.getTime());
            return Promise.resolve(ended[0] ?? null);
          }
          return Promise.resolve(null);
        }),
        findUnique: jest.fn(({ where }: any) =>
          Promise.resolve(sessions.find((s) => s.id === where.id) ?? null),
        ),
        create: jest.fn(({ data }: any) => {
          const s = {
            id: `session-${sessions.length + 1}`,
            cutoffCommandIssued: false,
            cutoffVerified: false,
            ...data,
          };
          sessions.push(s);
          return Promise.resolve(s);
        }),
        updateMany: jest.fn(({ where, data }: any) => {
          let count = 0;
          for (const s of sessions) {
            if (
              s.id === where.id &&
              s.cutoffCommandIssued === where.cutoffCommandIssued &&
              s.status === where.status
            ) {
              Object.assign(s, data);
              count++;
            }
          }
          return Promise.resolve({ count });
        }),
        update: jest.fn(({ where, data }: any) => {
          const s = sessions.find((item) => item.id === where.id);
          if (s) Object.assign(s, data);
          return Promise.resolve(s);
        }),
      },
      remoteCommand: {
        findUnique: jest.fn(({ where }: any) =>
          Promise.resolve(
            commands.find((c) => c.idempotencyKey === where.idempotencyKey) ?? null,
          ),
        ),
        create: jest.fn(({ data }: any) => {
          const c = { id: `cmd-${commands.length + 1}`, attemptCount: 0, ...data };
          commands.push(c);
          return Promise.resolve(c);
        }),
        update: jest.fn(({ where, data }: any) => {
          const c = commands.find((item) => item.id === where.id);
          if (c) Object.assign(c, data);
          return Promise.resolve(c);
        }),
      },
      chargingAutomationLog: {
        create: jest.fn(({ data }: any) => {
          const log = { id: `log-${logs.length + 1}`, ...data };
          logs.push(log);
          return Promise.resolve(log);
        }),
      },
      scooter: {
        findFirst: jest.fn(() => Promise.resolve(baseScooter())),
        update: jest.fn().mockResolvedValue({}),
      },
      scooterIntegration: {
        updateMany: jest.fn(({ where, data }: any) => {
          for (const item of integrations) {
            if (item.scooterId === where.scooterId) Object.assign(item, data);
          }
          return Promise.resolve({ count: 1 });
        }),
      },
    };

    service = new ChargingAutomationService(
      prismaMock,
      config as unknown as ConfigService,
      notifications as never,
      provider,
    );
  });

  it.each([80, 85, 90, 95, 100])(
    'executes locked, verified cutoff when battery reaches configured %i%% threshold',
    async (limit) => {
      const scooter = baseScooter(limit);
      provider.setMockState('mock-rizta-z-001', {
        batteryPercent: limit,
        isCharging: true,
        isConnected: true,
      });

      await service.evaluateTelemetry({
        scooter,
        batteryPercent: limit,
        isCharging: true,
        chargerConnected: true,
        chargingState: ChargingState.CHARGING,
        isConnected: true,
        sourceTimestamp: new Date(),
        isStale: false,
      });

      expect(sessions).toHaveLength(1);
      expect(sessions[0].status).toBe(SessionStatus.COMPLETED);
      expect(sessions[0].stopReason).toBe(StopReason.AUTO_CUTOFF);
      expect(sessions[0].cutoffVerified).toBe(true);
      expect(commands).toHaveLength(1);
      expect(commands[0].status).toBe(CommandStatus.VERIFIED_SUCCESS);

      const postStatus = await provider.getChargingStatus('mock-rizta-z-001');
      expect(postStatus.isCharging).toBe(false);

      expect(notifications.send).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: NotificationEventType.CHARGING_STOPPED_VERIFIED,
          body: expect.stringContaining(`has reached ${limit}%`),
        }),
      );
    },
  );

  it('continues monitoring without stopping when threshold is not reached', async () => {
    const scooter = baseScooter(90);
    await service.evaluateTelemetry({
      scooter,
      batteryPercent: 89,
      isCharging: true,
      chargerConnected: true,
      chargingState: ChargingState.CHARGING,
      isConnected: true,
      sourceTimestamp: new Date(),
      isStale: false,
    });

    expect(sessions).toHaveLength(1);
    expect(sessions[0].status).toBe(SessionStatus.ACTIVE);
    expect(commands).toHaveLength(0);
  });

  it('prevents duplicate OFF commands on concurrent or repeated threshold ticks', async () => {
    const scooter = baseScooter(90);
    provider.setMockState('mock-rizta-z-001', { batteryPercent: 90, isCharging: true });
    const readingTime = new Date(Date.now() - 500);

    await Promise.all([
      service.evaluateTelemetry({
        scooter,
        batteryPercent: 90,
        isCharging: true,
        chargerConnected: true,
        chargingState: ChargingState.CHARGING,
        isConnected: true,
        sourceTimestamp: readingTime,
        isStale: false,
      }),
      service.evaluateTelemetry({
        scooter,
        batteryPercent: 91,
        isCharging: true,
        chargerConnected: true,
        chargingState: ChargingState.CHARGING,
        isConnected: true,
        sourceTimestamp: readingTime,
        isStale: false,
      }),
    ]);

    expect(commands).toHaveLength(1);
  });

  it('does NOT report success if OFF command was acknowledged but scooter stays charging', async () => {
    const scooter = baseScooter(90);
    provider.setMockState('mock-rizta-z-001', {
      batteryPercent: 90,
      isCharging: true,
      faultMode: 'STOP_ACK_WITHOUT_ACTUAL_STOP',
    });

    await service.evaluateTelemetry({
      scooter,
      batteryPercent: 90,
      isCharging: true,
      chargerConnected: true,
      chargingState: ChargingState.CHARGING,
      isConnected: true,
      sourceTimestamp: new Date(),
      isStale: false,
    });

    expect(commands[0].status).toBe(CommandStatus.VERIFICATION_FAILED);
    expect(sessions[0].status).toBe(SessionStatus.FAILED);
    expect(sessions[0].cutoffVerified).toBe(false);
    expect(notifications.send).not.toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: NotificationEventType.CHARGING_STOPPED_VERIFIED,
      }),
    );
    expect(notifications.send).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: NotificationEventType.CUTOFF_FAILED,
      }),
    );
  });

  it('handles failed OFF command with bounded retries and failure notification', async () => {
    const scooter = baseScooter(90);
    provider.setMockState('mock-rizta-z-001', {
      batteryPercent: 90,
      isCharging: true,
      faultMode: 'STOP_COMMAND_FAILED',
    });

    await service.evaluateTelemetry({
      scooter,
      batteryPercent: 90,
      isCharging: true,
      chargerConnected: true,
      chargingState: ChargingState.CHARGING,
      isConnected: true,
      sourceTimestamp: new Date(),
      isStale: false,
    });

    expect(commands[0].attemptCount).toBe(2);
    expect(commands[0].status).toBe(CommandStatus.FAILED);
    expect(sessions[0].status).toBe(SessionStatus.FAILED);
    expect(
      logs.some((l) => l.eventType === AutomationEventType.RETRY_ATTEMPT),
    ).toBe(true);
    expect(notifications.send).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: NotificationEventType.CUTOFF_FAILED }),
    );
  });

  it('aborts immediately and marks integration expired on AUTH_EXPIRED during cutoff', async () => {
    const scooter = baseScooter(90);
    provider.setMockState('mock-rizta-z-001', {
      batteryPercent: 90,
      isCharging: true,
      faultMode: 'AUTH_EXPIRED',
    });

    await service.evaluateTelemetry({
      scooter,
      batteryPercent: 90,
      isCharging: true,
      chargerConnected: true,
      chargingState: ChargingState.CHARGING,
      isConnected: true,
      sourceTimestamp: new Date(),
      isStale: false,
    });

    expect(commands[0].attemptCount).toBe(1);
    expect(integrations[0].authStatus).toBe('EXPIRED');
    expect(notifications.send).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: NotificationEventType.AUTH_EXPIRED }),
    );
  });

  it('never executes automatic cutoff on stale battery readings', async () => {
    const scooter = baseScooter(90);
    await service.evaluateTelemetry({
      scooter,
      batteryPercent: 95,
      isCharging: true,
      chargerConnected: true,
      chargingState: ChargingState.CHARGING,
      isConnected: true,
      sourceTimestamp: new Date(Date.now() - 600_000),
      isStale: true,
    });

    expect(commands).toHaveLength(0);
    expect(
      logs.some((l) => l.eventType === AutomationEventType.STALE_READING_SKIPPED),
    ).toBe(true);
    expect(notifications.send).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: NotificationEventType.STALE_READING }),
    );
  });

  it('skips cutoff when scooter is disconnected', async () => {
    const scooter = baseScooter(90);
    await service.evaluateTelemetry({
      scooter,
      batteryPercent: 92,
      isCharging: true,
      chargerConnected: true,
      chargingState: ChargingState.DISCONNECTED,
      isConnected: false,
      sourceTimestamp: new Date(),
      isStale: false,
    });

    expect(commands).toHaveLength(0);
    expect(notifications.send).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: NotificationEventType.SCOOTER_DISCONNECTED,
      }),
    );
  });

  it('supports manual start and verified manual stop overrides', async () => {
    sessions.push({
      id: 'session-manual',
      scooterId: 'scooter-1',
      status: SessionStatus.ACTIVE,
      startedAt: new Date(Date.now() - 30_000),
      cutoffCommandIssued: false,
    });

    const stopRes = await service.manualStopCharging('user-1');
    expect(stopRes.verifiedStopped).toBe(true);
    expect(sessions[0].status).toBe(SessionStatus.MANUAL_STOPPED);

    const startRes = await service.manualStartCharging('user-1');
    expect(startRes.isCharging).toBe(true);
  });
});
