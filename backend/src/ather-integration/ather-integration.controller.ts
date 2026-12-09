import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { AtherIntegrationService } from './ather-integration.service';
import { ConfigureTokenDto } from './dto/configure-token.dto';

@ApiTags('Integration')
@ApiBearerAuth()
@Controller('integration')
export class AtherIntegrationController {
  constructor(private readonly integrationService: AtherIntegrationService) {}

  @Get('status')
  @ApiOperation({ summary: 'Get active Ather integration status (never exposes secrets)' })
  getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.integrationService.getIntegrationStatus(user.userId);
  }

  @Post('configure-token')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Store owner-supplied Ather Bearer token encrypted at rest on backend (Option 1 experimental mode)',
  })
  configureToken(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfigureTokenDto,
  ) {
    return this.integrationService.configureOwnerToken(user.userId, dto);
  }

  @Post('test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Run connection and authentication health test against provider' })
  testConnection(@CurrentUser() user: AuthenticatedUser) {
    return this.integrationService.testConnection(user.userId);
  }

  @Post('disconnect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Disconnect scooter integration and revoke stored credentials' })
  disconnect(@CurrentUser() user: AuthenticatedUser) {
    return this.integrationService.disconnectIntegration(user.userId);
  }
}
