import { Injectable } from '@nestjs/common';
import { AtherProviderError } from '../errors/ather-provider.error';
import {
  AtherProvider,
  BatteryStatusResult,
  ChargingStatusResult,
  ConnectionTestResult,
  RemoteCommandAck,
} from '../interfaces/ather-provider.interface';

/**
 * Placeholder adapter for Phase 5 Option 1 (user-supplied Ather Bearer token against
 * undocumented cerberus.ather.io endpoints). Disabled until Phase 5 supervised verification.
 */
@Injectable()
export class ExperimentalCerberusProvider implements AtherProvider {
  readonly providerName = 'ExperimentalCerberusProvider';
  readonly isMock = false;

  async getBatteryStatus(_vehicleId: string): Promise<BatteryStatusResult> {
    throw new AtherProviderError(
      'NOT_CONFIGURED',
      'Experimental Cerberus provider is disabled until Phase 5 integration verification.',
      false,
    );
  }

  async getChargingStatus(_vehicleId: string): Promise<ChargingStatusResult> {
    throw new AtherProviderError(
      'NOT_CONFIGURED',
      'Experimental Cerberus provider is disabled until Phase 5 integration verification.',
      false,
    );
  }

  async startCharging(_vehicleId: string): Promise<RemoteCommandAck> {
    throw new AtherProviderError(
      'NOT_CONFIGURED',
      'Experimental Cerberus provider is disabled until Phase 5 integration verification.',
      false,
    );
  }

  async stopCharging(_vehicleId: string): Promise<RemoteCommandAck> {
    throw new AtherProviderError(
      'NOT_CONFIGURED',
      'Experimental Cerberus provider is disabled until Phase 5 integration verification.',
      false,
    );
  }

  async testConnection(_vehicleId: string): Promise<ConnectionTestResult> {
    return {
      connected: false,
      authValid: false,
      latencyMs: 0,
      providerName: this.providerName,
      isMock: false,
      message: 'Experimental Cerberus integration not yet enabled (Phase 5).',
      checkedAt: new Date(),
    };
  }
}
