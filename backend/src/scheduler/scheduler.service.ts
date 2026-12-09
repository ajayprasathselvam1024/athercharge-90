import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { BatteryMonitoringService } from '../battery-monitoring/battery-monitoring.service';

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private readonly INTERVAL_NAME = 'battery-monitoring-poll';
  private isTickRunning = false;
  private lastTickAt: Date | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly monitoringService: BatteryMonitoringService,
  ) {}

  onModuleInit(): void {
    if (process.env.DISABLE_SCHEDULER === 'true' || process.env.NODE_ENV === 'test') {
      return;
    }

    const pollIntervalSec = Math.max(
      10,
      this.configService.get<number>('monitoring.pollIntervalSec') ?? 30,
    );
    const interval = setInterval(() => {
      void this.runTick();
    }, pollIntervalSec * 1000);

    this.schedulerRegistry.addInterval(this.INTERVAL_NAME, interval);
    this.logger.log(`Started battery monitoring scheduler (interval=${pollIntervalSec}s)`);
  }

  onModuleDestroy(): void {
    if (this.schedulerRegistry.doesExist('interval', this.INTERVAL_NAME)) {
      this.schedulerRegistry.deleteInterval(this.INTERVAL_NAME);
    }
  }

  async runTick(): Promise<boolean> {
    if (this.isTickRunning) {
      this.logger.debug('Skipped overlapping monitoring tick');
      return false;
    }

    this.isTickRunning = true;
    try {
      await this.monitoringService.pollAllScooters();
      this.lastTickAt = new Date();
      return true;
    } finally {
      this.isTickRunning = false;
    }
  }

  getStatus() {
    return {
      isTickRunning: this.isTickRunning,
      lastTickAt: this.lastTickAt,
      pollIntervalSec: this.configService.get<number>('monitoring.pollIntervalSec') ?? 30,
    };
  }
}
