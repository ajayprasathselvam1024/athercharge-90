import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { AtherIntegrationService } from './ather-integration.service';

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
