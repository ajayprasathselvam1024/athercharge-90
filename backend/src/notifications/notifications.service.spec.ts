import { ConfigService } from '@nestjs/config';
import { NotificationDeliveryStatus, NotificationEventType } from '@prisma/client';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let stored: any[];
  let prismaMock: any;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    stored = [];
    prismaMock = {
      notificationLog: {
        findFirst: jest.fn(({ where }: any) =>
          Promise.resolve(
            stored.find(
              (n) => n.userId === where.userId && n.dedupeKey === where.dedupeKey,
            ) ?? null,
          ),
        ),
        create: jest.fn(({ data }: any) => {
          const row = { id: `notif-${stored.length + 1}`, ...data };
          stored.push(row);
          return Promise.resolve(row);
        }),
        findMany: jest.fn(() => Promise.resolve(stored)),
        count: jest.fn(() => Promise.resolve(stored.length)),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          apnsDeviceToken: 'apns-token-123456',
        }),
      },
    };
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
  });

  it('logs notifications in LOGGED_ONLY mode when push providers are disabled and deduplicates keys', async () => {
    const config = { get: jest.fn(() => false) } as unknown as ConfigService;
    service = new NotificationsService(prismaMock, config);

    const first = await service.send({
      userId: 'user-1',
      eventType: NotificationEventType.CHARGING_STOPPED_VERIFIED,
      title: 'Charging Completed',
      body: 'Charging completed! Your Ather Rizta Z has reached 90%.',
      dedupeKey: 'stopped:session-1',
    });

    const duplicate = await service.send({
      userId: 'user-1',
      eventType: NotificationEventType.CHARGING_STOPPED_VERIFIED,
      title: 'Charging Completed',
      body: 'Charging completed! Your Ather Rizta Z has reached 90%.',
      dedupeKey: 'stopped:session-1',
    });

    expect(first?.deliveryStatus).toBe(NotificationDeliveryStatus.LOGGED_ONLY);
    expect(duplicate).toBeNull();
    expect(stored).toHaveLength(1);
  });

  it('dispatches free ntfy push notification when NTFY_ENABLED is true', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
    } as Response);

    const config = {
      get: jest.fn((key: string) => {
        if (key === 'ntfy.enabled') return true;
        if (key === 'ntfy.serverUrl') return 'https://ntfy.sh';
        if (key === 'ntfy.topic') return 'athercharge90-secret-topic';
        return false;
      }),
    } as unknown as ConfigService;

    service = new NotificationsService(prismaMock, config);
    const res = await service.send({
      userId: 'user-1',
      eventType: NotificationEventType.CHARGING_STOPPED_VERIFIED,
      title: 'Charging Completed',
      body: 'Charging completed! Your Ather Rizta Z has reached 90%.',
    });

    expect(res?.deliveryChannel).toBe('NTFY');
    expect(res?.deliveryStatus).toBe(NotificationDeliveryStatus.DELIVERED);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://ntfy.sh/athercharge90-secret-topic',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
