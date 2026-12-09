import { Module } from '@nestjs/common';
import { AtherIntegrationModule } from '../ather-integration/ather-integration.module';
import { ChargingAutomationModule } from '../charging-automation/charging-automation.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BatteryMonitoringService } from './battery-monitoring.service';

@Module({
  imports: [AtherIntegrationModule, ChargingAutomationModule, NotificationsModule],
  providers: [BatteryMonitoringService],
  exports: [BatteryMonitoringService],
})
export class BatteryMonitoringModule {}
