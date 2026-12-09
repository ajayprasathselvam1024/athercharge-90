import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class DeviceTokenDto {
  @ApiPropertyOptional({ description: 'APNs hex device token; pass null or omit to clear' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  deviceToken?: string | null;
}
