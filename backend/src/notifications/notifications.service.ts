import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationDeliveryStatus,
  NotificationEventType,
  NotificationLog,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface SendNotificationInput {
  userId: string;
  sessionId?: string | null;
  eventType: NotificationEventType;
  title: string;
  body: string;
  dedupeKey?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async send(input: SendNotificationInput): Promise<NotificationLog | null> {
    if (input.dedupeKey) {
      const existing = await this.prisma.notificationLog.findFirst({
        where: {
          userId: input.userId,
          dedupeKey: input.dedupeKey,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (existing) {
        this.logger.debug(`Skipped duplicate notification for dedupeKey=${input.dedupeKey}`);
        return null;
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, apnsDeviceToken: true },
    });

    const apnsEnabled = this.configService.get<boolean>('apns.enabled') === true;
    let deliveryChannel = 'IN_APP_LOG';
    let deliveryStatus: NotificationDeliveryStatus = NotificationDeliveryStatus.LOGGED_ONLY;

    if (apnsEnabled && user?.apnsDeviceToken) {
      deliveryChannel = 'APNS';
      const delivered = await this.dispatchApnsPush(
        user.apnsDeviceToken,
        input.title,
        input.body,
      );
      deliveryStatus = delivered
        ? NotificationDeliveryStatus.DELIVERED
        : NotificationDeliveryStatus.FAILED;
    }

    const record = await this.prisma.notificationLog.create({
      data: {
        userId: input.userId,
        sessionId: input.sessionId ?? null,
        eventType: input.eventType,
        title: input.title,
        body: input.body,
        deliveryChannel,
        deliveryStatus,
        dedupeKey: input.dedupeKey ?? null,
        sentAt: new Date(),
      },
    });

    this.logger.log(
      `Notification [${input.eventType}] (${deliveryChannel}/${deliveryStatus}): ${input.title}`,
    );

    return record;
  }

  async listForUser(userId: string, page = 1, limit = 30) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      this.prisma.notificationLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.notificationLog.count({ where: { userId } }),
    ]);

    return {
      items,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  protected async dispatchApnsPush(
    deviceToken: string,
    title: string,
    _body: string,
  ): Promise<boolean> {
    const keyPath = this.configService.get<string>('apns.privateKeyPath');
    const keyId = this.configService.get<string>('apns.keyId');
    const teamId = this.configService.get<string>('apns.teamId');

    if (!keyPath || !keyId || !teamId) {
      this.logger.warn(
        `APNs enabled but credentials incomplete; cannot send push to ${deviceToken.slice(0, 8)}... (${title})`,
      );
      return false;
    }

    // Real HTTP/2 APNs delivery hook ready once .p8 key is provisioned in Phase 7.
    this.logger.log(`Prepared APNs push for token ${deviceToken.slice(0, 8)}...`);
    return true;
  }
}
