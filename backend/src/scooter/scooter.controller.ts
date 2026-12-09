import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ScooterService } from './scooter.service';

@ApiTags('Scooter')
@ApiBearerAuth()
@Controller('scooter')
export class ScooterController {
  constructor(private readonly scooterService: ScooterService) {}

  @Get()
  @ApiOperation({ summary: 'Get primary Ather Rizta Z overview and settings summary' })
  getScooter(@CurrentUser() user: AuthenticatedUser) {
    return this.scooterService.getScooterSummary(user.userId);
  }

  @Get('battery')
  @ApiOperation({ summary: 'Retrieve live battery percentage and freshness status' })
  getBattery(@CurrentUser() user: AuthenticatedUser) {
    return this.scooterService.getBatteryReading(user.userId);
  }

  @Get('charging-status')
  @ApiOperation({ summary: 'Retrieve live charging status and active session summary' })
  getChargingStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.scooterService.getChargingStatus(user.userId);
  }
}
