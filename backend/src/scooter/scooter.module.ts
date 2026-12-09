import { Module } from '@nestjs/common';
import { AtherIntegrationModule } from '../ather-integration/ather-integration.module';
import { ScooterController } from './scooter.controller';
import { ScooterService } from './scooter.service';

@Module({
  imports: [AtherIntegrationModule],
  controllers: [ScooterController],
  providers: [ScooterService],
  exports: [ScooterService],
})
export class ScooterModule {}
