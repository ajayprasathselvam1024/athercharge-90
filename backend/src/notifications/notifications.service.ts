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
    const ntfyEnabled = this.configService.get<boolean>('ntfy.enabled') === true;
    const telegramEnabled = this.configService.get<boolean>('telegram.enabled') === true;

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
    } else if (ntfyEnabled) {
      deliveryChannel = 'NTFY';
      const delivered = await this.dispatchNtfyPush(input.title, input.body, input.eventType);
      deliveryStatus = delivered
        ? NotificationDeliveryStatus.DELIVERED
        : NotificationDeliveryStatus.FAILED;
    } else if (telegramEnabled) {
      deliveryChannel = 'TELEGRAM';
      const delivered = await this.dispatchTelegramMessage(input.title, input.body);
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

    this.logger.log(`Prepared APNs push for token ${deviceToken.slice(0, 8)}...`);
    return true;
  }

  protected async dispatchNtfyPush(
    title: string,
    body: string,
    eventType: NotificationEventType,
  ): Promise<boolean> {
    const serverUrl = this.configService.get<string>('ntfy.serverUrl') || 'https://ntfy.sh';
    const topic = this.configService.get<string>('ntfy.topic');

    if (!topic) {
      this.logger.warn('NTFY_ENABLED=true but NTFY_TOPIC is empty.');
      return false;
    }

    const isCritical =
      eventType === NotificationEventType.CUTOFF_FAILED ||
      eventType === NotificationEventType.AUTH_EXPIRED;

    try {
      const response = await fetch(`${serverUrl}/${encodeURIComponent(topic)}`, {
        method: 'POST',
        headers: {
          Title: title,
          Priority: isCritical ? 'high' : 'default',
          Tags: eventType === NotificationEventType.CHARGING_STOPPED_VERIFIED ? 'zap,white_check_mark' : 'battery',
        },
        body,
      });
      if (!response.ok) {
        this.logger.warn(`ntfy dispatch failed with HTTP ${response.status}`);
        return false;
      }
      return true;
    } catch (err) {
      this.logger.warn(`ntfy dispatch error: ${err instanceof Error ? err.message : 'unknown'}`);
      return false;
    }
  }

  protected async dispatchTelegramMessage(title: string, body: string): Promise<boolean> {
    const botToken = this.configService.get<string>('telegram.botToken');
    const chatId = this.configService.get<string>('telegram.chatId');

    if (!botToken || !chatId) {
      this.logger.warn('TELEGRAM_ENABLED=true but botToken or chatId is missing.');
      return false;
    }

    try {
      const response = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: `${title}\n${body}`,
          }),
        },
      );
      return response.ok;
    } catch (err) {
      this.logger.warn(`Telegram dispatch error: ${err instanceof Error ? err.message : 'unknown'}`);
      return false;
    }
  }
}
