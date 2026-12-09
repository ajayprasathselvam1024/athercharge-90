import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChargingState } from '@prisma/client';
import { decryptSecret } from '../../common/crypto/token-cipher.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AtherProviderError } from '../errors/ather-provider.error';
import {
  AtherProvider,
  BatteryStatusResult,
  ChargingStatusResult,
  ConnectionTestResult,
  RemoteCommandAck,
} from '../interfaces/ather-provider.interface';

interface CerberusShadowPayload {
  data?: Record<string, unknown>;
  telemetry?: Record<string, unknown>;
}

/**
 * Option 1 experimental adapter communicating with Ather's undocumented mobile gateway
 * (cerberus.ather.io) using an owner-supplied Bearer token encrypted at rest in MySQL.
 *
 * Disabled by default (ATHER_PROVIDER_MODE=mock, ATHER_ENABLE_REAL_CUTOFF=false).
 * Never bypasses Firebase App Check or extracts credentials from the iOS client.
 */
@Injectable()
export class ExperimentalCerberusProvider implements AtherProvider {
  readonly providerName = 'ExperimentalCerberusProvider';
  readonly isMock = false;

  private readonly logger = new Logger(ExperimentalCerberusProvider.name);
  private readonly baseUrl = 'https://cerberus.ather.io';

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async getBatteryStatus(vehicleId: string): Promise<BatteryStatusResult> {
    const raw = await this.fetchReportedProperties(vehicleId);
    const { bike, timestamp } = this.extractTelemetrySections(raw);

    const socRaw = bike.battery_soc ?? bike.soc ?? bike.shortSOC;
    const batteryPercent =
      typeof socRaw === 'number'
        ? Math.round(socRaw)
        : typeof socRaw === 'string'
          ? Math.round(Number(socRaw))
          : NaN;

    if (!Number.isFinite(batteryPercent) || batteryPercent < 0 || batteryPercent > 100) {
      throw new AtherProviderError(
        'API_UNAVAILABLE',
        'Cerberus shadow response did not contain a valid battery_soc value',
        true,
      );
    }

    const rangeRaw = bike.range;
    const estimatedRangeKm =
      typeof rangeRaw === 'number'
        ? rangeRaw
        : typeof rangeRaw === 'string' && !Number.isNaN(Number(rangeRaw))
          ? Number(rangeRaw)
          : null;

    const vehicleState = String(bike.vehicle_state ?? '').toLowerCase();
    const isConnected = vehicleState !== 'offline' && vehicleState !== 'disconnected';

    return {
      vehicleId,
      batteryPercent,
      estimatedRangeKm,
      timestamp,
      isConnected,
      providerName: this.providerName,
    };
  }

  async getChargingStatus(vehicleId: string): Promise<ChargingStatusResult> {
    const raw = await this.fetchReportedProperties(vehicleId);
    const { bike, charging, timestamp } = this.extractTelemetrySections(raw);

    const chargingStatusRaw = String(charging.chargingStatus ?? '').toLowerCase();
    const heartbeatRaw = String(charging.chargingHeartBeat ?? '').toLowerCase();
    const chargerConnectedRaw = String(charging.chargerConnected ?? '').toLowerCase();
    const vehicleState = String(bike.vehicle_state ?? '').toLowerCase();

    const isCharging =
      chargingStatusRaw === 'charging' ||
      heartbeatRaw === 'on' ||
      vehicleState === 'charging';
    const chargerConnected =
      isCharging || chargerConnectedRaw === 'on' || chargerConnectedRaw === 'true';

    let chargingState: ChargingState = ChargingState.NOT_CHARGING;
    if (vehicleState === 'offline' || vehicleState === 'disconnected') {
      chargingState = ChargingState.DISCONNECTED;
    } else if (isCharging) {
      chargingState = ChargingState.CHARGING;
    } else if (chargingStatusRaw === 'charged' || vehicleState === 'charged') {
      chargingState = ChargingState.CHARGED;
    }

    return {
      vehicleId,
      isCharging,
      chargerConnected,
      chargingState,
      timestamp,
      isConnected: chargingState !== ChargingState.DISCONNECTED,
      providerName: this.providerName,
    };
  }

  async startCharging(vehicleId: string): Promise<RemoteCommandAck> {
    return this.sendRemoteChargingShadow(vehicleId, 'start');
  }

  async stopCharging(vehicleId: string): Promise<RemoteCommandAck> {
    return this.sendRemoteChargingShadow(vehicleId, 'stop');
  }

  async testConnection(vehicleId: string): Promise<ConnectionTestResult> {
    const started = Date.now();
    try {
      const status = await this.getChargingStatus(vehicleId);
      return {
        connected: status.isConnected,
        authValid: true,
        latencyMs: Math.max(1, Date.now() - started),
        providerName: this.providerName,
        isMock: false,
        message: 'Connected to Cerberus shadow telemetry (experimental mode).',
        checkedAt: new Date(),
      };
    } catch (err) {
      const isAuthError = err instanceof AtherProviderError && err.code === 'AUTH_EXPIRED';
      return {
        connected: false,
        authValid: !isAuthError,
        latencyMs: Math.max(1, Date.now() - started),
        providerName: this.providerName,
        isMock: false,
        message: err instanceof Error ? err.message : 'Connection test failed',
        checkedAt: new Date(),
      };
    }
  }

  private async sendRemoteChargingShadow(
    vehicleId: string,
    action: 'start' | 'stop',
  ): Promise<RemoteCommandAck> {
    const token = await this.resolveBearerToken(vehicleId);
    const requestId = `ma_${vehicleId}`;
    const url = `${this.baseUrl}/api/v1/devices/shadows/scooters?uuid=${encodeURIComponent(vehicleId)}`;

    const body = {
      state: {
        desired: {
          remote_charging: {
            state: 1,
            action,
            error: '0',
            timestamp: Date.now(),
          },
        },
      },
      request_id: requestId,
    };

    await this.requestJson(url, {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    });

    this.logger.warn(
      `Dispatched experimental Cerberus remote_charging=${action} shadow write for ${vehicleId}`,
    );

    return {
      accepted: true,
      requestId,
      acknowledgedAt: new Date(),
      message: `Cerberus shadow accepted remote_charging=${action} (pending verification)`,
    };
  }

  private async fetchReportedProperties(vehicleId: string): Promise<CerberusShadowPayload> {
    const token = await this.resolveBearerToken(vehicleId);
    const url = `${this.baseUrl}/api/v1/devices/shadows/scooters/properties?uuid=${encodeURIComponent(vehicleId)}&state=reported`;
    return this.requestJson<CerberusShadowPayload>(url, { method: 'GET', token });
  }

  private async resolveBearerToken(vehicleId: string): Promise<string> {
    const envOverride = process.env.ATHER_BEARER_TOKEN?.trim();
    if (envOverride) {
      return envOverride;
    }

    const scooter = await this.prisma.scooter.findFirst({
      where: { externalVehicleId: vehicleId },
      include: { integration: true },
    });

    const encrypted = scooter?.integration?.encryptedCredentials;
    if (!encrypted) {
      throw new AtherProviderError(
        'NOT_CONFIGURED',
        'No Ather Bearer token configured on backend. Configure an owner token first.',
        false,
      );
    }

    const key =
      this.configService.get<string>('ather.credentialEncryptionKey') ||
      'dev_only_aes_key_material_change_in_prod';

    const decrypted = decryptSecret(encrypted, key);
    const parsed = JSON.parse(decrypted) as { bearerToken?: string };
    if (!parsed.bearerToken) {
      throw new AtherProviderError(
        'NOT_CONFIGURED',
        'Stored integration credentials did not include a bearerToken.',
        false,
      );
    }
    return parsed.bearerToken;
  }

  private async requestJson<T>(
    url: string,
    opts: { method: string; token: string; body?: string },
  ): Promise<T> {
    const timeoutMs = this.configService.get<number>('ather.requestTimeoutMs') ?? 15000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: opts.method,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Accept: 'application/json',
          Authorization: `Bearer ${opts.token}`,
          Source: 'ATHER_APP_IOS/13.5.1',
          'X-Platform': 'iOS',
          'X-Platform-Version': '17.5.1',
          'User-Agent': 'ktor-client',
        },
        body: opts.body,
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        throw new AtherProviderError(
          'AUTH_EXPIRED',
          `Cerberus returned HTTP ${response.status} (token expired or unauthorized)`,
          false,
        );
      }

      if (response.status === 429) {
        throw new AtherProviderError(
          'RATE_LIMITED',
          'Cerberus rate limit exceeded (HTTP 429)',
          true,
        );
      }

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new AtherProviderError(
          'API_UNAVAILABLE',
          `Cerberus HTTP ${response.status}: ${text.slice(0, 200)}`,
          response.status >= 500,
        );
      }

      return (await response.json()) as T;
    } catch (err) {
      if (err instanceof AtherProviderError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AtherProviderError(
          'NETWORK_TIMEOUT',
          `Cerberus request timed out after ${timeoutMs}ms`,
          true,
        );
      }
      throw new AtherProviderError(
        'API_UNAVAILABLE',
        err instanceof Error ? err.message : 'Network failure contacting Cerberus',
        true,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private extractTelemetrySections(raw: CerberusShadowPayload): {
    bike: Record<string, unknown>;
    charging: Record<string, unknown>;
    timestamp: Date;
  } {
    const container = (raw.data as Record<string, unknown> | undefined) ?? (raw as Record<string, unknown>);
    const telemetry =
      (container.telemetry as Record<string, unknown> | undefined) ?? container;
    const bike =
      (telemetry.bike as Record<string, unknown> | undefined) ??
      (container['telemetry.bike'] as Record<string, unknown> | undefined) ??
      telemetry;
    const charging =
      (telemetry.charging as Record<string, unknown> | undefined) ??
      (container['telemetry.charging'] as Record<string, unknown> | undefined) ??
      telemetry;

    const rawTs = bike.last_synced_time ?? charging.last_synced_time ?? container.timestamp;
    let timestamp = new Date();
    if (typeof rawTs === 'number' && Number.isFinite(rawTs)) {
      timestamp = new Date(rawTs > 1_000_000_000_000 ? rawTs : rawTs * 1000);
    } else if (typeof rawTs === 'string' && rawTs.trim()) {
      const numeric = Number(rawTs);
      if (Number.isFinite(numeric)) {
        timestamp = new Date(numeric > 1_000_000_000_000 ? numeric : numeric * 1000);
      } else {
        const parsed = new Date(rawTs);
        if (!Number.isNaN(parsed.getTime())) {
          timestamp = parsed;
        }
      }
    }

    return { bike, charging, timestamp };
  }
}
