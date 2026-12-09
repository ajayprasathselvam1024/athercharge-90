import { Injectable, Logger } from '@nestjs/common';
import { ChargingState } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AtherProviderError } from '../errors/ather-provider.error';
import {
  AtherProvider,
  BatteryStatusResult,
  ChargingStatusResult,
  ConnectionTestResult,
  RemoteCommandAck,
} from '../interfaces/ather-provider.interface';

export type MockFaultMode =
  | 'NONE'
  | 'AUTH_EXPIRED'
  | 'NETWORK_TIMEOUT'
  | 'RATE_LIMITED'
  | 'SCOOTER_DISCONNECTED'
  | 'STOP_COMMAND_FAILED'
  | 'STOP_ACK_WITHOUT_ACTUAL_STOP'
  | 'STALE_TIMESTAMP';

export interface MockVehicleState {
  batteryPercent: number;
  isCharging: boolean;
  chargerConnected: boolean;
  isConnected: boolean;
  estimatedRangeKm: number;
  timestamp: Date;
  faultMode: MockFaultMode;
  autoIncrementOnRead: boolean;
}

@Injectable()
export class MockAtherProvider implements AtherProvider {
  readonly providerName = 'MockAtherProvider';
  readonly isMock = true;

  private readonly logger = new Logger(MockAtherProvider.name);
  private readonly vehicles = new Map<string, MockVehicleState>();

  private getOrInitState(vehicleId: string): MockVehicleState {
    let state = this.vehicles.get(vehicleId);
    if (!state) {
      state = {
        batteryPercent: 67,
        isCharging: true,
        chargerConnected: true,
        isConnected: true,
        estimatedRangeKm: 74,
        timestamp: new Date(),
        faultMode: 'NONE',
        autoIncrementOnRead: false,
      };
      this.vehicles.set(vehicleId, state);
    }
    return state;
  }

  setMockState(vehicleId: string, patch: Partial<MockVehicleState>): MockVehicleState {
    const current = this.getOrInitState(vehicleId);
    const updated: MockVehicleState = {
      ...current,
      ...patch,
      timestamp: patch.timestamp ?? new Date(),
    };
    this.vehicles.set(vehicleId, updated);
    return updated;
  }

  getMockState(vehicleId: string): MockVehicleState {
    return { ...this.getOrInitState(vehicleId) };
  }

  resetAll(): void {
    this.vehicles.clear();
  }

  private assertHealthyForTelemetry(state: MockVehicleState): void {
    switch (state.faultMode) {
      case 'AUTH_EXPIRED':
        throw new AtherProviderError('AUTH_EXPIRED', 'Mock Ather token expired', false);
      case 'NETWORK_TIMEOUT':
        throw new AtherProviderError('NETWORK_TIMEOUT', 'Mock Ather API request timed out', true);
      case 'RATE_LIMITED':
        throw new AtherProviderError('RATE_LIMITED', 'Mock Ather API rate limit exceeded', true);
      case 'SCOOTER_DISCONNECTED':
        throw new AtherProviderError('SCOOTER_DISCONNECTED', 'Mock scooter is offline', true);
      default:
        break;
    }
    if (!state.isConnected) {
      throw new AtherProviderError('SCOOTER_DISCONNECTED', 'Mock scooter is disconnected', true);
    }
  }

  async getBatteryStatus(vehicleId: string): Promise<BatteryStatusResult> {
    const state = this.getOrInitState(vehicleId);
    this.assertHealthyForTelemetry(state);

    if (state.autoIncrementOnRead && state.isCharging && state.batteryPercent < 100) {
      state.batteryPercent = Math.min(100, state.batteryPercent + 1);
      state.estimatedRangeKm = Math.round(state.batteryPercent * 1.1);
      if (state.faultMode !== 'STALE_TIMESTAMP') {
        state.timestamp = new Date();
      }
    }

    const readingTimestamp =
      state.faultMode === 'STALE_TIMESTAMP'
        ? state.timestamp
        : new Date();

    return {
      vehicleId,
      batteryPercent: state.batteryPercent,
      estimatedRangeKm: state.estimatedRangeKm,
      timestamp: readingTimestamp,
      isConnected: state.isConnected,
      providerName: this.providerName,
    };
  }

  async getChargingStatus(vehicleId: string): Promise<ChargingStatusResult> {
    const state = this.getOrInitState(vehicleId);
    this.assertHealthyForTelemetry(state);

    let chargingState: ChargingState = ChargingState.NOT_CHARGING;
    if (!state.isConnected) {
      chargingState = ChargingState.DISCONNECTED;
    } else if (state.isCharging) {
      chargingState = ChargingState.CHARGING;
    } else if (state.batteryPercent >= 100) {
      chargingState = ChargingState.CHARGED;
    }

    const readingTimestamp =
      state.faultMode === 'STALE_TIMESTAMP'
        ? state.timestamp
        : new Date();

    return {
      vehicleId,
      isCharging: state.isCharging,
      chargerConnected: state.chargerConnected,
      chargingState,
      timestamp: readingTimestamp,
      isConnected: state.isConnected,
      providerName: this.providerName,
    };
  }

  async startCharging(vehicleId: string): Promise<RemoteCommandAck> {
    const state = this.getOrInitState(vehicleId);
    this.assertHealthyForTelemetry(state);

    if (!state.chargerConnected) {
      throw new AtherProviderError(
        'COMMAND_REJECTED',
        'Charger cable is not connected to the scooter',
        false,
      );
    }

    state.isCharging = true;
    state.timestamp = new Date();
    const requestId = `mock_start_${randomUUID().slice(0, 8)}`;
    this.logger.debug(`Mock startCharging accepted for ${vehicleId} (${requestId})`);

    return {
      accepted: true,
      requestId,
      acknowledgedAt: new Date(),
      message: 'Mock remote charging START acknowledged',
    };
  }

  async stopCharging(vehicleId: string): Promise<RemoteCommandAck> {
    const state = this.getOrInitState(vehicleId);
    this.assertHealthyForTelemetry(state);

    if (state.faultMode === 'STOP_COMMAND_FAILED') {
      throw new AtherProviderError(
        'COMMAND_REJECTED',
        'Mock remote charging STOP command failed at scooter gateway',
        true,
      );
    }

    const requestId = `mock_stop_${randomUUID().slice(0, 8)}`;

    if (state.faultMode === 'STOP_ACK_WITHOUT_ACTUAL_STOP') {
      this.logger.warn(
        `Mock stopCharging acknowledged WITHOUT changing isCharging for ${vehicleId} (fault simulation)`,
      );
      return {
        accepted: true,
        requestId,
        acknowledgedAt: new Date(),
        message: 'Mock remote charging STOP acknowledged (scooter remained charging)',
      };
    }

    state.isCharging = false;
    state.timestamp = new Date();
    this.logger.debug(`Mock stopCharging accepted and stopped for ${vehicleId} (${requestId})`);

    return {
      accepted: true,
      requestId,
      acknowledgedAt: new Date(),
      message: 'Mock remote charging STOP acknowledged',
    };
  }

  async testConnection(vehicleId: string): Promise<ConnectionTestResult> {
    const started = Date.now();
    const state = this.getOrInitState(vehicleId);

    if (state.faultMode === 'AUTH_EXPIRED') {
      return {
        connected: false,
        authValid: false,
        latencyMs: Date.now() - started,
        providerName: this.providerName,
        isMock: true,
        message: 'Mock authentication token expired',
        checkedAt: new Date(),
      };
    }

    if (state.faultMode === 'NETWORK_TIMEOUT' || state.faultMode === 'SCOOTER_DISCONNECTED' || !state.isConnected) {
      return {
        connected: false,
        authValid: true,
        latencyMs: Date.now() - started,
        providerName: this.providerName,
        isMock: true,
        message: 'Mock scooter unreachable or disconnected',
        checkedAt: new Date(),
      };
    }

    return {
      connected: true,
      authValid: true,
      latencyMs: Math.max(1, Date.now() - started),
      providerName: this.providerName,
      isMock: true,
      message: 'Mock Ather Rizta Z integration healthy (simulation mode)',
      checkedAt: new Date(),
    };
  }
}
