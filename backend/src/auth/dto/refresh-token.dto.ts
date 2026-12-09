import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({ description: 'Opaque refresh token issued during login or previous refresh' })
  @IsString()
  @MinLength(20)
  refreshToken!: string;
}
