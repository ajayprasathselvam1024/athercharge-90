import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateChargingSettingsDto } from './dto/update-charging-settings.dto';

describe('UpdateChargingSettingsDto', () => {
  it.each([80, 85, 90, 95, 100])('accepts allowed threshold %i%%', async (targetPercent) => {
    const dto = plainToInstance(UpdateChargingSettingsDto, { targetPercent });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it.each([50, 73, 91, 105])('rejects unsupported threshold %i%%', async (targetPercent) => {
    const dto = plainToInstance(UpdateChargingSettingsDto, { targetPercent });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
