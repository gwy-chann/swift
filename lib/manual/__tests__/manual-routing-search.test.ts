import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  resolveManualRouteForRole,
  searchManualProcedures,
  searchManualFaqs,
} from '../types.ts';
import {
  MANUAL_CASHIER,
  MANUAL_MECHANIC,
  MANUAL_INVENTORY,
  MANUAL_ADMIN,
  ALL_ROLE_MANUALS,
} from '../manual-data.ts';

describe('Manual Routing & Role Resolution Contract', () => {
  it('resolves admin role to /admin/manual', () => {
    assert.strictEqual(resolveManualRouteForRole('admin', null), '/admin/manual');
    assert.strictEqual(resolveManualRouteForRole(null, 'admin'), '/admin/manual');
    assert.strictEqual(resolveManualRouteForRole('staff', 'admin'), '/admin/manual');
  });

  it('resolves cashier role to /manual/cashier', () => {
    assert.strictEqual(resolveManualRouteForRole('staff', 'cashier'), '/manual/cashier');
    assert.strictEqual(resolveManualRouteForRole(null, 'cashier'), '/manual/cashier');
    assert.strictEqual(resolveManualRouteForRole(null, 'CASHIER'), '/manual/cashier');
  });

  it('resolves mechanic role to /manual/mechanic', () => {
    assert.strictEqual(resolveManualRouteForRole('staff', 'mechanic'), '/manual/mechanic');
    assert.strictEqual(resolveManualRouteForRole(null, 'mechanic'), '/manual/mechanic');
    assert.strictEqual(resolveManualRouteForRole(null, 'Mechanic'), '/manual/mechanic');
  });

  it('resolves inventory_clerk and inventory roles to /manual/inventory', () => {
    assert.strictEqual(resolveManualRouteForRole('staff', 'inventory_clerk'), '/manual/inventory');
    assert.strictEqual(resolveManualRouteForRole(null, 'inventory_clerk'), '/manual/inventory');
    assert.strictEqual(resolveManualRouteForRole(null, 'inventory'), '/manual/inventory');
  });

  it('falls back to /manual for unauthenticated or unknown roles', () => {
    assert.strictEqual(resolveManualRouteForRole(null, null), '/manual');
    assert.strictEqual(resolveManualRouteForRole('', ''), '/manual');
    assert.strictEqual(resolveManualRouteForRole('unknown', 'guest'), '/manual');
  });
});

describe('Manual Search & Procedure Filtering Contract', () => {
  it('returns all procedures when search query is empty or whitespace', () => {
    const all = MANUAL_CASHIER.procedures;
    assert.strictEqual(searchManualProcedures(all, '').length, all.length);
    assert.strictEqual(searchManualProcedures(all, '   ').length, all.length);
  });

  it('filters procedures by title (case-insensitive)', () => {
    const results = searchManualProcedures(MANUAL_CASHIER.procedures, 'drawer balancing');
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, 'cashier-drawer');
  });

  it('filters procedures by summary keyword', () => {
    const results = searchManualProcedures(MANUAL_MECHANIC.procedures, 'fitment');
    assert.ok(results.length >= 1);
    assert.strictEqual(results[0].id, 'mechanic-compat');
  });

  it('filters procedures by tags', () => {
    const results = searchManualProcedures(MANUAL_INVENTORY.procedures, 'shrinkage');
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, 'inventory-audits');
  });

  it('filters procedures by step instructions or details', () => {
    const results = searchManualProcedures(MANUAL_ADMIN.procedures, 'bi-monthly payroll');
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, 'admin-attendance');
  });

  it('returns empty array when query does not match any procedure', () => {
    const results = searchManualProcedures(MANUAL_CASHIER.procedures, 'nonexistent-xyz-query');
    assert.strictEqual(results.length, 0);
  });
});

describe('Manual FAQ Search Filtering Contract', () => {
  it('returns all FAQs when query is empty', () => {
    assert.strictEqual(searchManualFaqs(MANUAL_CASHIER.faqs, '').length, MANUAL_CASHIER.faqs.length);
  });

  it('matches FAQ questions and answers', () => {
    const matchedByQuestion = searchManualFaqs(MANUAL_CASHIER.faqs, 'scratched');
    assert.strictEqual(matchedByQuestion.length, 1);

    const matchedByAnswer = searchManualFaqs(MANUAL_CASHIER.faqs, '80mm thermal paper');
    assert.strictEqual(matchedByAnswer.length, 1);
  });
});

describe('Role Manuals Data Completeness & Schema Invariants', () => {
  const roles: Array<keyof typeof ALL_ROLE_MANUALS> = ['cashier', 'mechanic', 'inventory', 'admin'];

  it('contains valid data for all 4 roles', () => {
    for (const role of roles) {
      const data = ALL_ROLE_MANUALS[role];
      assert.ok(data, `Manual data for role '${role}' must exist`);
      assert.strictEqual(data.role, role);
      assert.ok(data.title.length > 0, `${role} title must not be empty`);
      assert.ok(data.roleMission.length > 0, `${role} mission must not be empty`);
      assert.ok(data.onboardingTasks.length >= 3, `${role} must have at least 3 onboarding tasks`);
      assert.ok(data.procedures.length >= 4, `${role} must have at least 4 procedures`);
      assert.ok(data.faqs.length >= 3, `${role} must have at least 3 FAQs`);
      assert.ok(data.cheatSheetSections.length >= 2, `${role} must have cheat sheet sections`);
    }
  });

  it('ensures all procedures have sequential steps with valid action verbs and non-empty tags', () => {
    const validVerbs = ['Click', 'Scan', 'Enter', 'Select', 'Review', 'Print', 'Verify', 'Count', 'Inspect'];
    const seenIds = new Set<string>();

    for (const role of roles) {
      const data = ALL_ROLE_MANUALS[role];
      for (const proc of data.procedures) {
        assert.ok(!seenIds.has(proc.id), `Duplicate procedure ID found: ${proc.id}`);
        seenIds.add(proc.id);

        assert.ok(proc.steps.length >= 2, `Procedure ${proc.id} must have at least 2 steps`);
        assert.ok(proc.tags.length >= 1, `Procedure ${proc.id} must have at least 1 tag`);

        proc.steps.forEach((step, idx) => {
          assert.strictEqual(step.stepNumber, idx + 1, `Step numbers in ${proc.id} must be sequential starting at 1`);
          assert.ok(validVerbs.includes(step.actionVerb), `Invalid action verb '${step.actionVerb}' in ${proc.id}`);
          assert.ok(step.instruction.length > 0, `Step instruction in ${proc.id} must not be empty`);
        });
      }
    }
  });
});
