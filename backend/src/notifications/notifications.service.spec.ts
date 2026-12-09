import { ConfigService } from '@nestjs/config';
import { NotificationDeliveryStatus, NotificationEventType } from '@prisma/client';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let stored: any[];
  let prismaMock: any;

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

  it('logs notifications in LOGGED_ONLY mode when APNs is disabled and deduplicates keys', async () => {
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
});
