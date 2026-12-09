import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { AtherIntegrationModule } from './ather-integration/ather-integration.module';
import { ScooterModule } from './scooter/scooter.module';
import { ChargingAutomationModule } from './charging-automation/charging-automation.module';
import { ChargingHistoryModule } from './charging-history/charging-history.module';
import { NotificationsModule } from './notifications/notifications.module';
import { BatteryMonitoringModule } from './battery-monitoring/battery-monitoring.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['../.env', '.env'],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          ttl: (configService.get<number>('throttle.ttlSec') ?? 60) * 1000,
          limit: configService.get<number>('throttle.limit') ?? 60,
        },
      ],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    UsersModule,
    AuthModule,
    AtherIntegrationModule,
    ScooterModule,
    NotificationsModule,
    ChargingHistoryModule,
    ChargingAutomationModule,
    BatteryMonitoringModule,
    SchedulerModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
