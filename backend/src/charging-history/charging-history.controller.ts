import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ChargingHistoryService } from './charging-history.service';

@ApiTags('Charging History & Logs')
@ApiBearerAuth()
@Controller('charging')
export class ChargingHistoryController {
  constructor(private readonly historyService: ChargingHistoryService) {}

  @Get('history')
  @ApiOperation({ summary: 'Get paginated charging session history with verification status' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.historyService.getSessionHistory(
      user.userId,
      page ? parseInt(page, 10) || 1 : 1,
      limit ? parseInt(limit, 10) || 20 : 20,
    );
  }

  @Get('automation-logs')
  @ApiOperation({ summary: 'Get paginated charging automation audit logs' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiQuery({ name: 'sessionId', required: false })
  getAutomationLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sessionId') sessionId?: string,
  ) {
    return this.historyService.getAutomationLogs(
      user.userId,
      page ? parseInt(page, 10) || 1 : 1,
      limit ? parseInt(limit, 10) || 50 : 50,
      sessionId,
    );
  }
}
