import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: {
    id: string;
    email: string;
    displayName: string;
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthTokensResponse> {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.createUserWithDefaultScooter({
      email: dto.email,
      passwordHash,
      displayName: dto.displayName,
    });

    this.logger.log(`Registered new user ${user.id}`);
    return this.issueTokenPair(user.id, user.email, user.displayName);
  }

  async login(dto: LoginDto): Promise<AuthTokensResponse> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokenPair(user.id, user.email, user.displayName);
  }

  async refresh(rawRefreshToken: string): Promise<AuthTokensResponse> {
    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Reuse detection: if a rotated/revoked token is replayed, revoke the entire token family.
    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      this.logger.warn(`Refresh token replay detected for user ${stored.userId}; family revoked`);
      throw new UnauthorizedException('Refresh token was already revoked');
    }

    if (stored.expiresAt <= new Date() || !stored.user.isActive) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    const nextPair = await this.issueTokenPair(
      stored.user.id,
      stored.user.email,
      stored.user.displayName,
      stored.familyId,
    );

    const nextHash = this.hashToken(nextPair.refreshToken);
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: {
        revokedAt: new Date(),
        replacedBy: nextHash,
      },
    });

    return nextPair;
  }

  async logout(rawRefreshToken: string): Promise<{ loggedOut: true }> {
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }

  async updateDeviceToken(userId: string, deviceToken: string | null): Promise<{ updated: true }> {
    await this.usersService.updateApnsDeviceToken(userId, deviceToken);
    return { updated: true };
  }

  private async issueTokenPair(
    userId: string,
    email: string,
    displayName: string,
    existingFamilyId?: string,
  ): Promise<AuthTokensResponse> {
    const accessExpiresIn = this.configService.get<string>('jwt.accessExpiresIn') || '15m';
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email },
      {
        secret: this.configService.get<string>('jwt.accessSecret'),
        expiresIn: accessExpiresIn,
      },
    );

    const rawRefreshToken = randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(rawRefreshToken);
    const familyId = existingFamilyId || randomUUID();
    const refreshDays = this.parseDays(
      this.configService.get<string>('jwt.refreshExpiresIn') || '30d',
    );
    const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        familyId,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: accessExpiresIn,
      user: {
        id: userId,
        email,
        displayName,
      },
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private parseDays(spec: string): number {
    const match = /^(\d+)d$/i.exec(spec.trim());
    return match ? parseInt(match[1], 10) : 30;
  }
}
