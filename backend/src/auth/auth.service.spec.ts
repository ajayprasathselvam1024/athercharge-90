import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  let usersService: {
    findByEmail: jest.Mock;
    createUserWithDefaultScooter: jest.Mock;
    updateApnsDeviceToken: jest.Mock;
  };
  let prisma: {
    refreshToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let jwtService: { signAsync: jest.Mock };
  let configService: { get: jest.Mock };

  beforeEach(() => {
    usersService = {
      findByEmail: jest.fn(),
      createUserWithDefaultScooter: jest.fn(),
      updateApnsDeviceToken: jest.fn(),
    };
    prisma = {
      refreshToken: {
        create: jest.fn().mockResolvedValue({ id: 'rt-1' }),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
    };
    configService = {
      get: jest.fn((key: string) => {
        const map: Record<string, string> = {
          'jwt.accessSecret': 'test-access-secret',
          'jwt.accessExpiresIn': '15m',
          'jwt.refreshExpiresIn': '30d',
        };
        return map[key];
      }),
    };

    authService = new AuthService(
      usersService as never,
      prisma as never,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );
  });

  it('registers a new user and issues tokens', async () => {
    usersService.findByEmail.mockResolvedValue(null);
    usersService.createUserWithDefaultScooter.mockResolvedValue({
      id: 'user-1',
      email: 'owner@athercharge90.local',
      displayName: 'Ajay',
    });

    const result = await authService.register({
      email: 'owner@athercharge90.local',
      password: 'Password123!',
      displayName: 'Ajay',
    });

    expect(result.accessToken).toBe('signed.jwt.token');
    expect(result.refreshToken).toBeTruthy();
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate registration email', async () => {
    usersService.findByEmail.mockResolvedValue({ id: 'existing' });
    await expect(
      authService.register({
        email: 'owner@athercharge90.local',
        password: 'Password123!',
        displayName: 'Ajay',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('verifies password on login and rejects invalid credentials', async () => {
    const hash = await bcrypt.hash('CorrectPass123!', 4);
    usersService.findByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'owner@athercharge90.local',
      displayName: 'Ajay',
      passwordHash: hash,
      isActive: true,
    });

    const ok = await authService.login({
      email: 'owner@athercharge90.local',
      password: 'CorrectPass123!',
    });
    expect(ok.accessToken).toBe('signed.jwt.token');

    await expect(
      authService.login({
        email: 'owner@athercharge90.local',
        password: 'WrongPassword!',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rotates refresh token and revokes token family on replay', async () => {
    prisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user-1',
        email: 'owner@athercharge90.local',
        displayName: 'Ajay',
        isActive: true,
      },
    });

    const rotated = await authService.refresh('raw_refresh_token_1234567890');
    expect(rotated.accessToken).toBe('signed.jwt.token');
    expect(prisma.refreshToken.update).toHaveBeenCalledTimes(1);

    // Replay of already-revoked token revokes entire family
    prisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'owner@athercharge90.local', displayName: 'Ajay', isActive: true },
    });

    await expect(authService.refresh('raw_refresh_token_1234567890')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { familyId: 'fam-1', revokedAt: null } }),
    );
  });
});
