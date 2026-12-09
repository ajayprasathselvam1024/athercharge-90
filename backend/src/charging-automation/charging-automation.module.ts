import { Module } from '@nestjs/common';
import { AtherIntegrationModule } from '../ather-integration/ather-integration.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ChargingAutomationController } from './charging-automation.controller';
import { ChargingAutomationService } from './charging-automation.service';
import { ChargingSettingsService } from './charging-settings.service';

@Module({
  imports: [AtherIntegrationModule, NotificationsModule],
  controllers: [ChargingAutomationController],
  providers: [ChargingSettingsService, ChargingAutomationService],
  exports: [ChargingSettingsService, ChargingAutomationService],
})
export class ChargingAutomationModule {}
