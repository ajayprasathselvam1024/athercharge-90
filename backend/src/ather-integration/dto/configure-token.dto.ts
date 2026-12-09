import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ConfigureTokenDto {
  @ApiProperty({
    description:
      'Owner-supplied Ather Bearer token stored AES-256-GCM encrypted on the backend (never returned to iOS)',
  })
  @IsString()
  @MinLength(20)
  @MaxLength(4096)
  bearerToken!: string;

  @ApiPropertyOptional({
    description: 'Optional Ather scooter UUID (defaults to current scooter externalVehicleId)',
  })
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  externalVehicleId?: string;
}
