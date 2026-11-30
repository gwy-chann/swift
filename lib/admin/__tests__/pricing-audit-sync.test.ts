import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getPricingRulesAction,
  updatePricingRulesAction,
  getPricingRulesAuditLogsAction
} from '../pricing-actions.ts';
import { SWIFT_DB } from '../../mock-data/index.ts';

describe('SIAA-120: Pricing Markup Rules & Labor Benchmark Sync & Audit Visibility', () => {
  beforeEach(async () => {
    // Reset baseline
    await updatePricingRulesAction({
      retailMarkup: 35,
      wholesaleMarkup: 18,
      aftermarketMarkup: 40,
      hourlyLaborRate: 450,
      userName: 'Admin System'
    });
  });

  it('Scenario 1: Partial updates preserve existing markup configurations without clobbering', async () => {
    // 1. Configure custom markups
    const step1 = await updatePricingRulesAction({
      retailMarkup: 38,
      wholesaleMarkup: 20,
      aftermarketMarkup: 45,
      userName: 'Store Owner',
      reason: 'Q4 markup adjustment'
    });
    assert.equal(step1.success, true);
    assert.equal(step1.data?.retailMarkup, 38);
    assert.equal(step1.data?.wholesaleMarkup, 20);
    assert.equal(step1.data?.aftermarketMarkup, 45);

    // 2. Perform a partial update modifying ONLY the hourly labor rate
    const step2 = await updatePricingRulesAction({
      hourlyLaborRate: 520,
      userName: 'Service Desk Manager',
      reason: 'Technician bay rate increase'
    });
    assert.equal(step2.success, true);
    assert.equal(step2.data?.hourlyLaborRate, 520, 'Hourly labor rate must update to 520');

    // Unmodified fields must NOT revert to 35, 18, 40!
    assert.equal(step2.data?.retailMarkup, 38, 'Retail markup must be preserved at 38%');
    assert.equal(step2.data?.wholesaleMarkup, 20, 'Wholesale markup must be preserved at 20%');
    assert.equal(step2.data?.aftermarketMarkup, 45, 'Aftermarket markup must be preserved at 45%');

    // Subsequent retrieval must also reflect the preserved values
    const current = await getPricingRulesAction();
    assert.equal(current.hourlyLaborRate, 520);
    assert.equal(current.retailMarkup, 38);
    assert.equal(current.wholesaleMarkup, 20);
    assert.equal(current.aftermarketMarkup, 45);
  });

  it('Scenario 2: Retrieval of immutable pricing rules audit logs', async () => {
    await updatePricingRulesAction({
      retailMarkup: 39,
      userName: 'Audit Test Admin',
      reason: 'Audit verification test'
    });

    const auditLogs = await getPricingRulesAuditLogsAction(10);
    assert.ok(Array.isArray(auditLogs), 'Audit logs must return an array');
    assert.ok(auditLogs.length > 0, 'Audit logs must contain at least one record');

    const latest = auditLogs[0];
    assert.ok(latest.id, 'Audit log must have an ID');
    assert.ok(latest.createdAt, 'Audit log must have a timestamp');
    assert.ok(latest.userName, 'Audit log must record user identity');
  });
});
