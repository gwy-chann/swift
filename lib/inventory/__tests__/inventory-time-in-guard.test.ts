import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getScannerButtonClass,
  getScannerButtonLabel,
  createScannerSessionInfo,
} from '../../pos/scanner-session.ts';
import { MANUAL_INVENTORY } from '../../manual/manual-data.ts';

describe('Inventory Clerk Active Shift Guard & Phone Scanner (SIAA-118)', () => {
  describe('Scanner Button Helpers', () => {
    it('returns green connected style for CONNECTED state', () => {
      const cls = getScannerButtonClass('CONNECTED');
      assert.ok(cls.includes('bg-success-light'));
      assert.ok(cls.includes('text-success'));
    });

    it('returns neutral surface style for DISCONNECTED state', () => {
      const cls = getScannerButtonClass('DISCONNECTED');
      assert.ok(cls.includes('bg-bg-surface'));
      assert.ok(cls.includes('text-text-primary'));
    });

    it('returns pulsing warning style for WAITING_FOR_DEVICE state', () => {
      const cls = getScannerButtonClass('WAITING_FOR_DEVICE');
      assert.ok(cls.includes('bg-warning-light'));
      assert.ok(cls.includes('animate-pulse'));
    });

    it('formats scanner button labels correctly across connection states', () => {
      assert.equal(getScannerButtonLabel('CONNECTED', 25), 'Phone Connected (25ms)');
      assert.equal(getScannerButtonLabel('CONNECTED'), 'Phone Connected (15ms)');
      assert.equal(getScannerButtonLabel('WAITING_FOR_DEVICE'), 'Waiting for Phone...');
      assert.equal(getScannerButtonLabel('DISCONNECTED'), 'Pair Phone Scanner');
    });

    it('creates inventory terminal scanner session info with INV-01 terminal ID', () => {
      const session = createScannerSessionInfo('INV-01');
      assert.equal(session.terminalId, 'INV-01');
      assert.ok(session.sessionKey.startsWith('pos-INV-01-'));
      assert.ok(session.pairingUrl.includes('/staff/pos/scanner?session='));
    });
  });

  describe('Inventory Clerk User Manual (MANUAL_INVENTORY)', () => {
    it('includes Time Clock as the first procedure in MANUAL_INVENTORY', () => {
      const firstProcedure = MANUAL_INVENTORY.procedures[0];
      assert.ok(firstProcedure);
      assert.equal(firstProcedure.id, 'inventory-clock');
      assert.equal(firstProcedure.title, 'Time Clock');
      assert.equal(firstProcedure.routePath, '/staff/clock');
      assert.ok(firstProcedure.steps.length >= 4);
    });

    it('includes attendance requirement alert in Time Clock procedure', () => {
      const clockProcedure = MANUAL_INVENTORY.procedures.find((p) => p.id === 'inventory-clock');
      assert.ok(clockProcedure);
      const attendanceAlert = clockProcedure.alerts?.find((a) => a.title === 'Attendance Requirement');
      assert.ok(attendanceAlert);
      assert.ok(attendanceAlert.message.includes('must be clocked into an active shift'));
    });

    it('includes attendance requirement alert in Barcode Verification procedure', () => {
      const tagProcedure = MANUAL_INVENTORY.procedures.find((p) => p.id === 'inventory-tags');
      assert.ok(tagProcedure);
      const alert = tagProcedure.alerts?.find((a) => a.title === 'Attendance Requirement');
      assert.ok(alert);
      assert.ok(alert.message.includes('must be clocked into an active shift'));
    });

    it('includes active shift alert in Physical Stock Count Audits procedure', () => {
      const auditProcedure = MANUAL_INVENTORY.procedures.find((p) => p.id === 'inventory-audits');
      assert.ok(auditProcedure);
      const alert = auditProcedure.alerts?.find((a) => a.title === 'Active Shift Required');
      assert.ok(alert);
      assert.ok(alert.message.includes('must be clocked into an active shift'));
    });

    it('emphasizes active shift requirement in the first onboarding task', () => {
      const onb1 = MANUAL_INVENTORY.onboardingTasks[0];
      assert.ok(onb1);
      assert.equal(onb1.id, 'i-onb-1');
      assert.ok(onb1.description.includes('Active shift time-in is required'));
    });
  });

  describe('Attendance Guard State Evaluation Logic', () => {
    function evaluateInventoryAuthorization(params: {
      role?: string | null;
      isShiftActive: boolean;
      shiftStatus: string;
      canManagePricing?: boolean;
    }): { isTimedIn: boolean; isAuthorizedRole: boolean } {
      const isAdmin = params.role?.toLowerCase() === 'admin' || Boolean(params.canManagePricing);
      const isInventoryClerk = params.role === 'inventory_clerk' || isAdmin;
      const isTimedIn = Boolean(isAdmin || (params.isShiftActive && params.shiftStatus === 'on_shift'));
      return {
        isTimedIn,
        isAuthorizedRole: isInventoryClerk,
      };
    }

    it('blocks inventory clerk when shift is idle', () => {
      const result = evaluateInventoryAuthorization({
        role: 'inventory_clerk',
        isShiftActive: false,
        shiftStatus: 'idle',
      });
      assert.equal(result.isAuthorizedRole, true);
      assert.equal(result.isTimedIn, false);
    });

    it('blocks inventory clerk when shift is on break', () => {
      const result = evaluateInventoryAuthorization({
        role: 'inventory_clerk',
        isShiftActive: true,
        shiftStatus: 'break',
      });
      assert.equal(result.isAuthorizedRole, true);
      assert.equal(result.isTimedIn, false);
    });

    it('blocks inventory clerk when shift is completed', () => {
      const result = evaluateInventoryAuthorization({
        role: 'inventory_clerk',
        isShiftActive: false,
        shiftStatus: 'completed',
      });
      assert.equal(result.isAuthorizedRole, true);
      assert.equal(result.isTimedIn, false);
    });

    it('allows inventory clerk when shift is actively on_shift', () => {
      const result = evaluateInventoryAuthorization({
        role: 'inventory_clerk',
        isShiftActive: true,
        shiftStatus: 'on_shift',
      });
      assert.equal(result.isAuthorizedRole, true);
      assert.equal(result.isTimedIn, true);
    });

    it('allows admin regardless of shift status', () => {
      const result = evaluateInventoryAuthorization({
        role: 'admin',
        isShiftActive: false,
        shiftStatus: 'idle',
      });
      assert.equal(result.isAuthorizedRole, true);
      assert.equal(result.isTimedIn, true);
    });

    it('rejects unauthorized roles like cashier or mechanic from inventory pricing tool', () => {
      const cashierResult = evaluateInventoryAuthorization({
        role: 'cashier',
        isShiftActive: true,
        shiftStatus: 'on_shift',
      });
      assert.equal(cashierResult.isAuthorizedRole, false);

      const mechanicResult = evaluateInventoryAuthorization({
        role: 'mechanic',
        isShiftActive: true,
        shiftStatus: 'on_shift',
      });
      assert.equal(mechanicResult.isAuthorizedRole, false);
    });
  });
});
