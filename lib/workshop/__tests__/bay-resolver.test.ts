import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  matchServiceBay,
  resolveBayHintFromService,
  resolveCanonicalServiceBay,
} from '../bay-resolver.ts';
import { MOCK_SERVICE_BAYS } from '../workshop-mock-data.ts';

describe('Automatic Service-to-Bay Resolver', () => {
  it('matches slash-formatted labor service bay strings to parenthesized service_bays records', () => {
    const match = matchServiceBay('Bay 3 / Mechanical Bay', MOCK_SERVICE_BAYS);
    assert.ok(match);
    assert.strictEqual(match.id, 'e0000000-0000-0000-0000-000000000003');
    assert.strictEqual(match.name, 'Bay 3 (Mechanical Bay)');
  });

  it('matches all 4 canonical labor service bay formats to their canonical service_bays UUIDs', () => {
    const cases: Array<[string, string]> = [
      ['Bay 1 / Quick Bay', 'e0000000-0000-0000-0000-000000000001'],
      ['Bay 2 / Scooter Bay', 'e0000000-0000-0000-0000-000000000002'],
      ['Bay 3 / Mechanical Bay', 'e0000000-0000-0000-0000-000000000003'],
      ['Bay 4 / Heavy Repair', 'e0000000-0000-0000-0000-000000000004'],
    ];

    for (const [hint, expectedId] of cases) {
      const match = matchServiceBay(hint, MOCK_SERVICE_BAYS);
      assert.ok(match, `Expected a match for "${hint}"`);
      assert.strictEqual(match.id, expectedId);
    }
  });

  it('resolves bay automatically from serviceCode when explicit bay is omitted', () => {
    const resolved = resolveCanonicalServiceBay({
      explicitBay: null,
      serviceCode: 'SRV-BRK-01',
      serviceName: 'Brake Caliper Flush & Bleeding',
      serviceBays: MOCK_SERVICE_BAYS,
    });

    assert.strictEqual(resolved.bayId, 'e0000000-0000-0000-0000-000000000003');
    assert.strictEqual(resolved.bayName, 'Bay 3 (Mechanical Bay)');
  });

  it('resolves bay automatically from serviceName even with "Labor:" prefix', () => {
    const hint = resolveBayHintFromService(null, 'Labor: CVT Cleaning & Regreasing', null);
    assert.strictEqual(hint, 'Bay 2 / Scooter Bay');

    const resolved = resolveCanonicalServiceBay({
      explicitBay: undefined,
      serviceCode: null,
      serviceName: 'Labor: CVT Cleaning & Regreasing',
      serviceBays: MOCK_SERVICE_BAYS,
    });

    assert.strictEqual(resolved.bayId, 'e0000000-0000-0000-0000-000000000002');
    assert.strictEqual(resolved.bayName, 'Bay 2 (Scooter Bay)');
  });

  it('ignores "Unassigned Bay" placeholder and falls back to service catalog lookup', () => {
    const resolved = resolveCanonicalServiceBay({
      explicitBay: 'Unassigned Bay',
      serviceCode: 'SRV-FORK-01',
      serviceName: 'Front Shock Re-oil & Seal Replacement',
      serviceBays: MOCK_SERVICE_BAYS,
    });

    assert.strictEqual(resolved.bayId, 'e0000000-0000-0000-0000-000000000004');
    assert.ok(resolved.bayName.includes('Bay 4'));
  });
});
