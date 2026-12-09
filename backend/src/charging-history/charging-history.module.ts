import { Module } from '@nestjs/common';
import { ChargingHistoryController } from './charging-history.controller';
import { ChargingHistoryService } from './charging-history.service';

@Module({
  controllers: [ChargingHistoryController],
  providers: [ChargingHistoryService],
  exports: [ChargingHistoryService],
})
export class ChargingHistoryModule {}
