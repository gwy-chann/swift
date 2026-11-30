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

  it('resolves cashier role to /staff/manual?role=cashier', () => {
    assert.strictEqual(resolveManualRouteForRole('staff', 'cashier'), '/staff/manual?role=cashier');
    assert.strictEqual(resolveManualRouteForRole(null, 'cashier'), '/staff/manual?role=cashier');
    assert.strictEqual(resolveManualRouteForRole(null, 'CASHIER'), '/staff/manual?role=cashier');
  });

  it('resolves mechanic role to /staff/manual?role=mechanic', () => {
    assert.strictEqual(resolveManualRouteForRole('staff', 'mechanic'), '/staff/manual?role=mechanic');
    assert.strictEqual(resolveManualRouteForRole(null, 'mechanic'), '/staff/manual?role=mechanic');
    assert.strictEqual(resolveManualRouteForRole(null, 'Mechanic'), '/staff/manual?role=mechanic');
  });

  it('resolves inventory_clerk and inventory roles to /staff/manual?role=inventory', () => {
    assert.strictEqual(resolveManualRouteForRole('staff', 'inventory_clerk'), '/staff/manual?role=inventory');
    assert.strictEqual(resolveManualRouteForRole(null, 'inventory_clerk'), '/staff/manual?role=inventory');
    assert.strictEqual(resolveManualRouteForRole(null, 'inventory'), '/staff/manual?role=inventory');
  });

  it('falls back to /staff/manual for unauthenticated or unknown roles', () => {
    assert.strictEqual(resolveManualRouteForRole(null, null), '/staff/manual');
    assert.strictEqual(resolveManualRouteForRole('', ''), '/staff/manual');
    assert.strictEqual(resolveManualRouteForRole('unknown', 'guest'), '/staff/manual');
  });
});

describe('Manual Search & Procedure Filtering Contract', () => {
  it('returns all procedures when search query is empty or whitespace', () => {
    const all = MANUAL_CASHIER.procedures;
    assert.strictEqual(searchManualProcedures(all, '').length, all.length);
    assert.strictEqual(searchManualProcedures(all, '   ').length, all.length);
  });

  it('filters procedures by title (case-insensitive)', () => {
    const results = searchManualProcedures(MANUAL_CASHIER.procedures, 'drawer count');
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, 'cashier-drawer');
  });

  it('filters procedures by summary keyword', () => {
    const results = searchManualProcedures(MANUAL_MECHANIC.procedures, 'compatibility');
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

describe('Beginner-Friendly vs Technical Dual-Keyword Discovery (SIAA-117)', () => {
  it('matches Cashier procedures with both beginner terms and technical terms', () => {
    // Beginner terms
    const changeMoney = searchManualProcedures(MANUAL_CASHIER.procedures, 'change money');
    assert.ok(changeMoney.some((p) => p.id === 'cashier-drawer'), 'Should match cashier-drawer via change money');

    const missingCash = searchManualProcedures(MANUAL_CASHIER.procedures, 'missing cash');
    assert.ok(missingCash.some((p) => p.id === 'cashier-drawer'), 'Should match cashier-drawer via missing cash');

    const receiptPaper = searchManualProcedures(MANUAL_CASHIER.procedures, 'receipt paper');
    assert.ok(receiptPaper.some((p) => p.id === 'cashier-paper'), 'Should match cashier-paper via receipt paper');

    // Technical terms
    const floatResult = searchManualProcedures(MANUAL_CASHIER.procedures, 'float');
    assert.ok(floatResult.some((p) => p.id === 'cashier-drawer'), 'Should match cashier-drawer via float');

    const discrepancyResult = searchManualProcedures(MANUAL_CASHIER.procedures, 'discrepancy');
    assert.ok(discrepancyResult.some((p) => p.id === 'cashier-drawer'), 'Should match cashier-drawer via discrepancy');

    const thermalResult = searchManualProcedures(MANUAL_CASHIER.procedures, 'thermal');
    assert.ok(thermalResult.some((p) => p.id === 'cashier-paper'), 'Should match cashier-paper via thermal');

    const safeDropResult = searchManualProcedures(MANUAL_CASHIER.procedures, 'safe drop');
    assert.ok(safeDropResult.some((p) => p.id === 'cashier-drawer'), 'Should match cashier-drawer via safe drop');
  });

  it('matches Mechanic procedures with both beginner terms and technical terms', () => {
    // Beginner terms
    const repairJob = searchManualProcedures(MANUAL_MECHANIC.procedures, 'repair job');
    assert.ok(repairJob.some((p) => p.id === 'mechanic-work-orders'), 'Should match repair jobs');

    const fixBike = searchManualProcedures(MANUAL_MECHANIC.procedures, 'fix bike');
    assert.ok(fixBike.some((p) => p.id === 'mechanic-work-orders'), 'Should match fix bike');

    const whatFits = searchManualProcedures(MANUAL_MECHANIC.procedures, 'what fits');
    assert.ok(whatFits.some((p) => p.id === 'mechanic-compat'), 'Should match what fits');

    const shelfLocation = searchManualProcedures(MANUAL_MECHANIC.procedures, 'shelf location');
    assert.ok(shelfLocation.some((p) => p.id === 'mechanic-search'), 'Should match shelf location');

    // Technical terms
    const workOrder = searchManualProcedures(MANUAL_MECHANIC.procedures, 'work order');
    assert.ok(workOrder.some((p) => p.id === 'mechanic-work-orders'), 'Should match work order');

    const fitment = searchManualProcedures(MANUAL_MECHANIC.procedures, 'fitment');
    assert.ok(fitment.some((p) => p.id === 'mechanic-compat'), 'Should match fitment');

    const laborRate = searchManualProcedures(MANUAL_MECHANIC.procedures, 'labor rate');
    assert.ok(laborRate.some((p) => p.id === 'mechanic-work-orders'), 'Should match labor rate');
  });

  it('matches Inventory procedures with both beginner terms and technical terms', () => {
    // Beginner terms
    const partNumber = searchManualProcedures(MANUAL_INVENTORY.procedures, 'part number');
    assert.ok(partNumber.some((p) => p.id === 'inventory-catalog'), 'Should match part number');

    const boxLocation = searchManualProcedures(MANUAL_INVENTORY.procedures, 'box location');
    assert.ok(boxLocation.some((p) => p.id === 'inventory-catalog'), 'Should match box location');

    const lowStockWarning = searchManualProcedures(MANUAL_INVENTORY.procedures, 'warning level');
    assert.ok(lowStockWarning.some((p) => p.id === 'inventory-reorder'), 'Should match warning level');

    const reportDamaged = searchManualProcedures(MANUAL_INVENTORY.procedures, 'report damaged item');
    assert.ok(reportDamaged.some((p) => p.id === 'inventory-audits'), 'Should match report damaged item');

    // Technical terms
    const sku = searchManualProcedures(MANUAL_INVENTORY.procedures, 'sku');
    assert.ok(sku.some((p) => p.id === 'inventory-catalog'), 'Should match sku');

    const binLocation = searchManualProcedures(MANUAL_INVENTORY.procedures, 'bin location');
    assert.ok(binLocation.some((p) => p.id === 'inventory-catalog'), 'Should match bin location');

    const parLevel = searchManualProcedures(MANUAL_INVENTORY.procedures, 'par level');
    assert.ok(parLevel.some((p) => p.id === 'inventory-reorder'), 'Should match par level');
  });

  it('matches Admin procedures with both beginner terms and technical terms', () => {
    // Beginner terms
    const whoDidWhat = searchManualProcedures(MANUAL_ADMIN.procedures, 'who did what');
    assert.ok(whoDidWhat.some((p) => p.id === 'admin-logs'), 'Should match who did what');

    const staffRoles = searchManualProcedures(MANUAL_ADMIN.procedures, 'staff roles');
    assert.ok(staffRoles.some((p) => p.id === 'admin-users'), 'Should match staff roles');

    const serviceFee = searchManualProcedures(MANUAL_ADMIN.procedures, 'service fee');
    assert.ok(serviceFee.some((p) => p.id === 'admin-rates'), 'Should match service fee');

    // Technical terms
    const auditTrail = searchManualProcedures(MANUAL_ADMIN.procedures, 'audit trail');
    assert.ok(auditTrail.some((p) => p.id === 'admin-logs'), 'Should match audit trail');

    const rbac = searchManualProcedures(MANUAL_ADMIN.procedures, 'rbac');
    assert.ok(rbac.some((p) => p.id === 'admin-users'), 'Should match rbac');
  });
});

describe('Manual FAQ Search Filtering Contract', () => {
  it('returns all FAQs when query is empty', () => {
    assert.strictEqual(searchManualFaqs(MANUAL_CASHIER.faqs, '').length, MANUAL_CASHIER.faqs.length);
  });

  it('matches FAQ questions and answers with beginner terms', () => {
    const matchedByQuestion = searchManualFaqs(MANUAL_CASHIER.faqs, 'scratched');
    assert.strictEqual(matchedByQuestion.length, 1);

    const matchedByAnswer = searchManualFaqs(MANUAL_CASHIER.faqs, '80mm receipt paper');
    assert.strictEqual(matchedByAnswer.length, 1);

    const matchedChangeFund = searchManualFaqs(MANUAL_CASHIER.faqs, 'change fund');
    assert.ok(matchedChangeFund.length >= 1);

    const matchedSafeDrop = searchManualFaqs(MANUAL_CASHIER.faqs, 'safe drop');
    assert.ok(matchedSafeDrop.length >= 1);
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
