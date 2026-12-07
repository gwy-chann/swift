import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildCustomLaborService, CUSTOM_LABOR_BAYS } from '../custom-labor.ts';
import { CartStore } from '../../store/cart-store.ts';

describe('POS Custom Labor Billing (Client-Decided Free or Manual Price)', () => {
  it('builds a manually priced custom LaborService', () => {
    const res = buildCustomLaborService({
      description: 'Electrical Wiring Trace',
      bay: 'Bay 3 / Mechanical Bay',
      isFree: false,
      price: 350
    });

    assert.equal(res.success, true);
    assert.ok(res.service, 'Service payload should be present');
    assert.ok(res.service.code.startsWith('CUST-LAB-'), 'Custom labor code must use CUST-LAB- prefix');
    assert.equal(res.service.rate, 350);
    assert.equal(res.service.bay, 'Bay 3 / Mechanical Bay');
    assert.equal(res.service.name, 'Electrical Wiring Trace');
  });

  it('builds a Free (₱0.00) custom LaborService when isFree is true', () => {
    const res = buildCustomLaborService({
      description: 'Quick Chain Tension Check',
      bay: 'Bay 1 / Quick Bay',
      isFree: true
    });

    assert.equal(res.success, true);
    assert.ok(res.service);
    assert.equal(res.service.rate, 0);
    assert.equal(res.service.name, 'Quick Chain Tension Check');
  });

  it('generates distinct codes for separate custom labor jobs so cart lines do not collide', () => {
    const first = buildCustomLaborService({
      description: 'Wiring Trace',
      bay: 'Bay 3 / Mechanical Bay',
      isFree: false,
      price: 200
    });
    const second = buildCustomLaborService({
      description: 'Exhaust Bracket Weld',
      bay: 'Bay 4 / Heavy Repair',
      isFree: true
    });

    assert.equal(first.success, true);
    assert.equal(second.success, true);
    assert.notEqual(first.service?.code, second.service?.code);
  });

  it('rejects invalid description, missing bay, special characters, or paid labor without positive price', () => {
    const emptyDesc = buildCustomLaborService({
      description: ' ',
      bay: 'Bay 1 / Quick Bay',
      isFree: true
    });
    assert.equal(emptyDesc.success, false);
    assert.ok(emptyDesc.error);

    const paidNoPrice = buildCustomLaborService({
      description: 'Carb Tune',
      bay: 'Bay 1 / Quick Bay',
      isFree: false,
      price: 0
    });
    assert.equal(paidNoPrice.success, false);

    const paidMissingPrice = buildCustomLaborService({
      description: 'Carb Tune',
      bay: 'Bay 1 / Quick Bay',
      isFree: false
    });
    assert.equal(paidMissingPrice.success, false);

    const specialCharDesc = buildCustomLaborService({
      description: 'Carb Tune <script>;--',
      bay: 'Bay 1 / Quick Bay',
      isFree: false,
      price: 150
    });
    assert.equal(specialCharDesc.success, false);
    assert.ok(specialCharDesc.error?.toLowerCase().includes('special characters'));
  });

  it('exposes standard repair bay options', () => {
    assert.ok(CUSTOM_LABOR_BAYS.length >= 4);
  });

  it('updates service item prices in CartStore for Free (₱0.00) and manual overrides', () => {
    const store = new CartStore();
    store.clearCart();

    store.addService(
      {
        code: 'SRV-BRK-01',
        name: 'Brake Caliper Flush',
        bay: 'Bay 3 / Mechanical Bay',
        rate: 250,
        duration: '30m'
      },
      1
    );
    store.addService(
      {
        code: 'SRV-OIL-01',
        name: 'Engine Oil Change',
        bay: 'Bay 1 / Quick Bay',
        rate: 150,
        duration: '20m'
      },
      1
    );

    assert.equal(store.getState().totals.total, 400);

    // Mark first Free and manually price second to ₱180
    const updatedTotals = store.updateServicePrices({
      'SRV-BRK-01': 0,
      'SRV-OIL-01': 180
    });
    assert.equal(updatedTotals.total, 180);

    // Mark all labor services Free -> ₱0.00 total
    const freeTotals = store.updateServicePrices({
      'SRV-BRK-01': 0,
      'SRV-OIL-01': 0
    });
    assert.equal(freeTotals.total, 0);
  });
});
