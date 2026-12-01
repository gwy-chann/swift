import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildCustomLaborService, CUSTOM_LABOR_PRESETS } from '../custom-labor.ts';

describe('POS Custom / Diagnostic Labor Billing (SIAA-126)', () => {
  it('builds a pro-rated custom LaborService from hourly benchmark rate', () => {
    const res = buildCustomLaborService(
      {
        description: 'Electrical Wiring Trace',
        durationMinutes: 90,
        bay: 'Bay 3 / Mechanical Bay'
      },
      450
    );

    assert.equal(res.success, true);
    assert.ok(res.service, 'Service payload should be present');
    assert.ok(res.service.code.startsWith('CUST-LAB-'), 'Custom labor code must use CUST-LAB- prefix');
    assert.equal(res.service.rate, 675);
    assert.equal(res.service.bay, 'Bay 3 / Mechanical Bay');
    assert.equal(res.service.duration, '90m');
    assert.equal(res.service.name, 'Electrical Wiring Trace (90m @ ₱450.00/hr)');
  });

  it('generates distinct codes for separate custom labor jobs so cart lines do not collide', () => {
    const first = buildCustomLaborService(
      { description: 'Wiring Trace', durationMinutes: 60, bay: 'Bay 3 / Mechanical Bay' },
      450
    );
    const second = buildCustomLaborService(
      { description: 'Exhaust Bracket Weld', durationMinutes: 30, bay: 'Bay 4 / Heavy Repair' },
      450
    );

    assert.equal(first.success, true);
    assert.equal(second.success, true);
    assert.notEqual(first.service?.code, second.service?.code);
  });

  it('recomputes pro-rated fee when hourly rate updates (e.g. ₱450 -> ₱500)', () => {
    const res = buildCustomLaborService(
      { description: 'ECU Diagnostic Scan', durationMinutes: 90, bay: 'Bay 3 / Mechanical Bay' },
      500
    );

    assert.equal(res.success, true);
    assert.equal(res.service?.rate, 750);
    assert.equal(res.service?.name, 'ECU Diagnostic Scan (90m @ ₱500.00/hr)');
  });

  it('rejects invalid description, duration, bay, or hourly rate', () => {
    const emptyDesc = buildCustomLaborService(
      { description: ' ', durationMinutes: 30, bay: 'Bay 1 / Quick Bay' },
      450
    );
    assert.equal(emptyDesc.success, false);
    assert.ok(emptyDesc.error);

    const zeroDur = buildCustomLaborService(
      { description: 'Carb Tune', durationMinutes: 0, bay: 'Bay 1 / Quick Bay' },
      450
    );
    assert.equal(zeroDur.success, false);

    const overMaxDur = buildCustomLaborService(
      { description: 'Full Frame Rebuild', durationMinutes: 1500, bay: 'Bay 4 / Heavy Repair' },
      450
    );
    assert.equal(overMaxDur.success, false);

    const badRate = buildCustomLaborService(
      { description: 'Carb Tune', durationMinutes: 30, bay: 'Bay 1 / Quick Bay' },
      0
    );
    assert.equal(badRate.success, false);

    const specialCharDesc = buildCustomLaborService(
      { description: 'Carb Tune <script>;--', durationMinutes: 30, bay: 'Bay 1 / Quick Bay' },
      450
    );
    assert.equal(specialCharDesc.success, false);
    assert.ok(specialCharDesc.error?.toLowerCase().includes('special characters'));
  });

  it('exposes standard duration presets', () => {
    assert.deepEqual(
      CUSTOM_LABOR_PRESETS.map((p) => p.minutes),
      [15, 30, 45, 60, 90, 120]
    );
  });
});
