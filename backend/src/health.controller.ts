import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './prisma/prisma.service';
import { SchedulerService } from './scheduler/scheduler.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly schedulerService: SchedulerService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Backend liveness, database health, and scheduler status' })
  async getHealth() {
    let databaseStatus: 'up' | 'down' = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      databaseStatus = 'down';
    }

    return {
      status: databaseStatus === 'up' ? 'ok' : 'degraded',
      database: databaseStatus,
      providerMode: this.configService.get<string>('ather.providerMode'),
      realCutoffEnabled: this.configService.get<boolean>('ather.enableRealCutoff'),
      scheduler: this.schedulerService.getStatus(),
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}
