import { ChargingState } from '@prisma/client';

export const ATHER_PROVIDER = Symbol('ATHER_PROVIDER');

export interface BatteryStatusResult {
  vehicleId: string;
  batteryPercent: number;
  estimatedRangeKm: number | null;
  timestamp: Date;
  isConnected: boolean;
  providerName: string;
}

export interface ChargingStatusResult {
  vehicleId: string;
  isCharging: boolean;
  chargerConnected: boolean;
  chargingState: ChargingState;
  timestamp: Date;
  isConnected: boolean;
  providerName: string;
}

export interface RemoteCommandAck {
  accepted: boolean;
  requestId: string;
  acknowledgedAt: Date;
  message: string;
}

export interface ConnectionTestResult {
  connected: boolean;
  authValid: boolean;
  latencyMs: number;
  providerName: string;
  isMock: boolean;
  message: string;
  checkedAt: Date;
}

export interface AtherProvider {
  readonly providerName: string;
  readonly isMock: boolean;

  getBatteryStatus(vehicleId: string): Promise<BatteryStatusResult>;
  getChargingStatus(vehicleId: string): Promise<ChargingStatusResult>;
  startCharging(vehicleId: string): Promise<RemoteCommandAck>;
  stopCharging(vehicleId: string): Promise<RemoteCommandAck>;
  testConnection(vehicleId: string): Promise<ConnectionTestResult>;
}
