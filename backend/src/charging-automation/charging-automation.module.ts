import { Module } from '@nestjs/common';
import { ChargingAutomationController } from './charging-automation.controller';
import { ChargingSettingsService } from './charging-settings.service';

@Module({
  controllers: [ChargingAutomationController],
  providers: [ChargingSettingsService],
  exports: [ChargingSettingsService],
})
export class ChargingAutomationModule {}
