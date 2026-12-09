import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ChargingSettingsService } from './charging-settings.service';
import { UpdateChargingSettingsDto } from './dto/update-charging-settings.dto';

@ApiTags('Charging')
@ApiBearerAuth()
@Controller('charging')
export class ChargingAutomationController {
  constructor(private readonly settingsService: ChargingSettingsService) {}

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
}
