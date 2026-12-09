import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Backend liveness, database health, and active provider mode' })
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
      pollIntervalSec: this.configService.get<number>('monitoring.pollIntervalSec'),
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}
