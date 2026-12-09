import { ChargingState } from '@prisma/client';
import { AtherProviderError } from '../errors/ather-provider.error';
import { MockAtherProvider } from './mock-ather.provider';

describe('MockAtherProvider', () => {
  let provider: MockAtherProvider;
  const vehicleId = 'mock-rizta-z-001';

  beforeEach(() => {
    provider = new MockAtherProvider();
    provider.resetAll();
  });

  it('returns default battery and charging status for Ather Rizta Z', async () => {
    const battery = await provider.getBatteryStatus(vehicleId);
    const charging = await provider.getChargingStatus(vehicleId);

    expect(battery.batteryPercent).toBe(67);
    expect(battery.isConnected).toBe(true);
    expect(charging.isCharging).toBe(true);
    expect(charging.chargingState).toBe(ChargingState.CHARGING);
  });

  it('starts and stops charging cleanly in healthy mock mode', async () => {
    const stopAck = await provider.stopCharging(vehicleId);
    expect(stopAck.accepted).toBe(true);

    const afterStop = await provider.getChargingStatus(vehicleId);
    expect(afterStop.isCharging).toBe(false);
    expect(afterStop.chargingState).toBe(ChargingState.NOT_CHARGING);

    const startAck = await provider.startCharging(vehicleId);
    expect(startAck.accepted).toBe(true);

    const afterStart = await provider.getChargingStatus(vehicleId);
    expect(afterStart.isCharging).toBe(true);
  });

  it('simulates AUTH_EXPIRED, NETWORK_TIMEOUT, and SCOOTER_DISCONNECTED errors', async () => {
    provider.setMockState(vehicleId, { faultMode: 'AUTH_EXPIRED' });
    await expect(provider.getBatteryStatus(vehicleId)).rejects.toMatchObject<Partial<AtherProviderError>>({
      code: 'AUTH_EXPIRED',
      retryable: false,
    });

    provider.setMockState(vehicleId, { faultMode: 'NETWORK_TIMEOUT' });
    await expect(provider.getChargingStatus(vehicleId)).rejects.toMatchObject<Partial<AtherProviderError>>({
      code: 'NETWORK_TIMEOUT',
      retryable: true,
    });

    provider.setMockState(vehicleId, { faultMode: 'SCOOTER_DISCONNECTED' });
    await expect(provider.stopCharging(vehicleId)).rejects.toMatchObject<Partial<AtherProviderError>>({
      code: 'SCOOTER_DISCONNECTED',
    });
  });

  it('simulates STOP_ACK_WITHOUT_ACTUAL_STOP for independent OFF verification testing', async () => {
    provider.setMockState(vehicleId, {
      batteryPercent: 90,
      isCharging: true,
      faultMode: 'STOP_ACK_WITHOUT_ACTUAL_STOP',
    });

    const ack = await provider.stopCharging(vehicleId);
    expect(ack.accepted).toBe(true);

    const status = await provider.getChargingStatus(vehicleId);
    expect(status.isCharging).toBe(true);
  });

  it('reports connection test failure when auth expires or scooter is offline', async () => {
    const healthy = await provider.testConnection(vehicleId);
    expect(healthy.connected).toBe(true);
    expect(healthy.authValid).toBe(true);

    provider.setMockState(vehicleId, { faultMode: 'AUTH_EXPIRED' });
    const expired = await provider.testConnection(vehicleId);
    expect(expired.connected).toBe(false);
    expect(expired.authValid).toBe(false);
  });
});
