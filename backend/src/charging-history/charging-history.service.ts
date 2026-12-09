import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChargingHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  private async getScooterIdForUser(userId: string): Promise<string> {
    const scooter = await this.prisma.scooter.findFirst({
      where: { userId },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!scooter) {
      throw new NotFoundException('Scooter not found for user');
    }
    return scooter.id;
  }

  async getSessionHistory(userId: string, page = 1, limit = 20) {
    const scooterId = await this.getScooterIdForUser(userId);
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const [sessions, total] = await Promise.all([
      this.prisma.chargingSession.findMany({
        where: { scooterId },
        orderBy: { startedAt: 'desc' },
        skip,
        take: safeLimit,
        include: {
          remoteCommands: {
            orderBy: { createdAt: 'desc' },
            take: 3,
            select: {
              id: true,
              commandType: true,
              triggerSource: true,
              status: true,
              verifiedAt: true,
              errorMessage: true,
            },
          },
        },
      }),
      this.prisma.chargingSession.count({ where: { scooterId } }),
    ]);

    return {
      items: sessions,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async getAutomationLogs(userId: string, page = 1, limit = 50, sessionId?: string) {
    const scooterId = await this.getScooterIdForUser(userId);
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const where = {
      scooterId,
      ...(sessionId ? { sessionId } : {}),
    };

    const [logs, total] = await Promise.all([
      this.prisma.chargingAutomationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.chargingAutomationLog.count({ where }),
    ]);

    return {
      items: logs,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }
}
