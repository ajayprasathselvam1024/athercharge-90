import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ChargingAutomationService } from './charging-automation.service';
import { ChargingSettingsService } from './charging-settings.service';
import { UpdateChargingSettingsDto } from './dto/update-charging-settings.dto';

@ApiTags('Charging')
@ApiBearerAuth()
@Controller('charging')
export class ChargingAutomationController {
  constructor(
    private readonly settingsService: ChargingSettingsService,
    private readonly automationService: ChargingAutomationService,
  ) {}

  @Get('settings')
  @ApiOperation({ summary: 'Get charging threshold and automation preferences' })
  getSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.settingsService.getSettingsForUser(user.userId);
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update charging threshold (80/85/90/95/100) and automation toggles' })
  updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateChargingSettingsDto,
  ) {
    return this.settingsService.updateSettingsForUser(user.userId, dto);
  }

  @Post('start')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually start remote charging on the scooter' })
  startCharging(@CurrentUser() user: AuthenticatedUser) {
    return this.automationService.manualStartCharging(user.userId);
  }

  @Post('stop')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually stop remote charging and independently verify OFF status' })
  stopCharging(@CurrentUser() user: AuthenticatedUser) {
    return this.automationService.manualStopCharging(user.userId);
  }
}
