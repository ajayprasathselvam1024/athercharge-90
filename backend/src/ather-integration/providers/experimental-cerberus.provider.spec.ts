import { ConfigService } from '@nestjs/config';
import { ChargingState } from '@prisma/client';
import { encryptSecret } from '../../common/crypto/token-cipher.util';
import { AtherProviderError } from '../errors/ather-provider.error';
import { ExperimentalCerberusProvider } from './experimental-cerberus.provider';

describe('ExperimentalCerberusProvider (mocked HTTP only)', () => {
  let provider: ExperimentalCerberusProvider;
  let fetchSpy: jest.SpyInstance;
  const encryptionKey = 'test_encryption_key_32_bytes';

  beforeEach(() => {
    delete process.env.ATHER_BEARER_TOKEN;
    const encrypted = encryptSecret(
      JSON.stringify({ bearerToken: 'owner-ather-jwt-token' }),
      encryptionKey,
    );

    const prismaMock = {
      scooter: {
        findFirst: jest.fn().mockResolvedValue({
          externalVehicleId: 'rizta-uuid-1',
          integration: { encryptedCredentials: encrypted },
        }),
      },
    };

    const configService = {
      get: jest.fn((key: string) => {
        if (key === 'ather.credentialEncryptionKey') return encryptionKey;
        if (key === 'ather.requestTimeoutMs') return 5000;
        return undefined;
      }),
    } as unknown as ConfigService;

    provider = new ExperimentalCerberusProvider(prismaMock as never, configService);
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
  });

  it('parses Cerberus shadow battery and charging telemetry accurately', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          telemetry: {
            bike: {
              battery_soc: 88,
              range: 92,
              vehicle_state: 'charging',
              last_synced_time: nowSec,
            },
            charging: {
              chargingStatus: 'Charging',
              chargingHeartBeat: 'on',
              chargerConnected: 'On',
            },
          },
        },
      }),
    } as Response);

    const battery = await provider.getBatteryStatus('rizta-uuid-1');
    const charging = await provider.getChargingStatus('rizta-uuid-1');

    expect(battery.batteryPercent).toBe(88);
    expect(battery.estimatedRangeKm).toBe(92);
    expect(charging.isCharging).toBe(true);
    expect(charging.chargingState).toBe(ChargingState.CHARGING);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/devices/shadows/scooters/properties?uuid=rizta-uuid-1'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer owner-ather-jwt-token',
        }),
      }),
    );
  });

  it('dispatches desired remote_charging=stop shadow command', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok' }),
    } as Response);

    const ack = await provider.stopCharging('rizta-uuid-1');
    expect(ack.accepted).toBe(true);
    expect(ack.requestId).toBe('ma_rizta-uuid-1');

    const [, init] = fetchSpy.mock.calls[0];
    const parsedBody = JSON.parse(init.body as string);
    expect(parsedBody.state.desired.remote_charging.action).toBe('stop');
  });

  it('maps HTTP 401 to non-retryable AUTH_EXPIRED error', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'Unauthorized',
    } as Response);

    await expect(provider.getBatteryStatus('rizta-uuid-1')).rejects.toMatchObject<
      Partial<AtherProviderError>
    >({
      code: 'AUTH_EXPIRED',
      retryable: false,
    });
  });

  it('maps HTTP 429 to retryable RATE_LIMITED error', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => 'Too Many Requests',
    } as Response);

    await expect(provider.getChargingStatus('rizta-uuid-1')).rejects.toMatchObject<
      Partial<AtherProviderError>
    >({
      code: 'RATE_LIMITED',
      retryable: true,
    });
  });
});
