import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'owner@athercharge90.local' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'AtherRiztaZ!90', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: 'Ajay Prasath' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName!: string;
}
