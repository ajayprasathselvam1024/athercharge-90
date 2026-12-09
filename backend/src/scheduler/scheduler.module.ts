import { Module } from '@nestjs/common';
import { BatteryMonitoringModule } from '../battery-monitoring/battery-monitoring.module';
import { SchedulerService } from './scheduler.service';

@Module({
  imports: [BatteryMonitoringModule],
  providers: [SchedulerService],
  exports: [SchedulerService],
})
export class SchedulerModule {}
