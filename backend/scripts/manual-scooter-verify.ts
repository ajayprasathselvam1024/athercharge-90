/**
 * Explicit, manually-triggered real-scooter verification script (Phase 5).
 * Automated tests NEVER execute this file.
 *
 * Usage (PowerShell):
 *   $env:ATHER_PROVIDER_MODE = "experimental_cerberus"
 *   $env:MANUAL_REAL_SCOOTER_TEST = "true"
 *   $env:ATHER_VEHICLE_UUID = "<your-scooter-uuid>"
 *   $env:ATHER_BEARER_TOKEN = "<your-ather-bearer-token>"
 *   # Optional for supervised stop test while physically next to scooter:
 *   # $env:MANUAL_ALLOW_REMOTE_STOP = "true"
 *   npm run test:manual-scooter
 */
import { ConfigService } from '@nestjs/config';
import configuration from '../src/config/configuration';
import { ExperimentalCerberusProvider } from '../src/ather-integration/providers/experimental-cerberus.provider';

async function main() {
  if (process.env.MANUAL_REAL_SCOOTER_TEST !== 'true') {
    console.error('Refusing to run: set MANUAL_REAL_SCOOTER_TEST=true explicitly.');
    process.exit(1);
  }
  if (process.env.ATHER_PROVIDER_MODE !== 'experimental_cerberus') {
    console.error('Refusing to run: set ATHER_PROVIDER_MODE=experimental_cerberus.');
    process.exit(1);
  }

  const vehicleId = process.env.ATHER_VEHICLE_UUID?.trim();
  const token = process.env.ATHER_BEARER_TOKEN?.trim();
  if (!vehicleId || !token) {
    console.error('Missing ATHER_VEHICLE_UUID or ATHER_BEARER_TOKEN.');
    process.exit(1);
  }

  const configMap = configuration() as unknown as Record<string, unknown>;
  const configService = {
    get: (key: string) =>
      key.split('.').reduce<unknown>((acc, part) => (acc as Record<string, unknown>)?.[part], configMap),
  } as unknown as ConfigService;

  const stubPrisma = {
    scooter: { findFirst: async () => null },
  };

  const provider = new ExperimentalCerberusProvider(stubPrisma as never, configService);

  console.log('1. Testing Cerberus connection...');
  const conn = await provider.testConnection(vehicleId);
  console.log('   Result:', conn);
  if (!conn.authValid) {
    process.exit(2);
  }

  console.log('2. Fetching live battery & charging status...');
  const battery = await provider.getBatteryStatus(vehicleId);
  const charging = await provider.getChargingStatus(vehicleId);
  console.log('   Battery:', battery);
  console.log('   Charging:', charging);

  if (process.env.MANUAL_ALLOW_REMOTE_STOP === 'true') {
    console.log('3. Supervised remote STOP requested -> sending stopCharging()...');
    const ack = await provider.stopCharging(vehicleId);
    console.log('   Ack:', ack);

    await new Promise((r) => setTimeout(r, 5000));
    const after = await provider.getChargingStatus(vehicleId);
    console.log('   Post-stop verified status:', after);
    if (after.isCharging) {
      console.error('   VERIFICATION FAILED: scooter still reports charging active.');
      process.exit(3);
    }
    console.log('   VERIFIED: charging stopped.');
  } else {
    console.log('3. Skipped remote STOP (set MANUAL_ALLOW_REMOTE_STOP=true for supervised cutoff test).');
  }
}

main().catch((err) => {
  console.error('Manual scooter verification failed:', err);
  process.exit(1);
});
