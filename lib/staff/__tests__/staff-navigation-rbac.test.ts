import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAFF_NAV_ITEMS,
  filterNavItemsByRole,
  getRolePrimaryRoute,
  getStaffViewTitle,
  ROLE_ROUTE_CONFIG,
} from '../navigation.ts';

describe('Staff Terminal Role-Aware Navigation (Admin & Cashier)', () => {
  describe('filterNavItemsByRole', () => {
    it('shows the 5 operational items for Cashier (pos, compat, history, clock, manual)', () => {
      const filtered = filterNavItemsByRole(STAFF_NAV_ITEMS, 'cashier');
      const ids = filtered.map((item) => item.id);

      assert.deepEqual(ids.sort(), ['clock', 'compat', 'history', 'manual', 'pos'].sort());
      assert.ok(!ids.includes('work-orders'), 'Workshop Repairs must be removed');
      assert.ok(!ids.includes('pricecheck'), 'Price Check must be removed');
      assert.ok(!ids.includes('search'), 'Staff Inventory Search must be removed');
    });

    it('renders all 5 navigation items for Admin', () => {
      const filtered = filterNavItemsByRole(STAFF_NAV_ITEMS, 'admin');
      const ids = filtered.map((item) => item.id);
      assert.equal(filtered.length, 5);
      assert.deepEqual(ids.sort(), ['clock', 'compat', 'history', 'manual', 'pos'].sort());
    });

    it('returns all items when role is undefined or empty', () => {
      const filteredUndefined = filterNavItemsByRole(STAFF_NAV_ITEMS, undefined);
      assert.equal(filteredUndefined.length, STAFF_NAV_ITEMS.length);

      const filteredEmpty = filterNavItemsByRole(STAFF_NAV_ITEMS, '');
      assert.equal(filteredEmpty.length, STAFF_NAV_ITEMS.length);
    });

    it('handles case-insensitive roles correctly', () => {
      const cashierUpper = filterNavItemsByRole(STAFF_NAV_ITEMS, 'CASHIER');
      assert.deepEqual(
        cashierUpper.map((i) => i.id).sort(),
        ['clock', 'compat', 'history', 'manual', 'pos'].sort()
      );
    });
  });

  describe('getRolePrimaryRoute', () => {
    it('identifies Cashier as authorized for POS', () => {
      const routeInfo = getRolePrimaryRoute('cashier');
      assert.equal(routeInfo.targetPath, '/staff/pos');
      assert.equal(routeInfo.isAuthorizedForPos, true);
    });

    it('identifies Admin as authorized for POS', () => {
      const routeInfo = getRolePrimaryRoute('admin');
      assert.equal(routeInfo.targetPath, '/staff/pos');
      assert.equal(routeInfo.isAuthorizedForPos, true);
    });

    it('handles undefined or unknown role with safe clock redirection', () => {
      const undefinedRole = getRolePrimaryRoute(undefined);
      assert.equal(undefinedRole.targetPath, '/staff/clock');
      assert.equal(undefinedRole.isAuthorizedForPos, false);

      const unknownRole = getRolePrimaryRoute('guest_contractor');
      assert.equal(unknownRole.targetPath, '/staff/clock');
      assert.equal(unknownRole.isAuthorizedForPos, false);
    });
  });

  describe('ROLE_ROUTE_CONFIG completeness', () => {
    it('contains configuration for admin and cashier roles', () => {
      const roles = ['admin', 'cashier'] as const;
      for (const role of roles) {
        assert.ok(ROLE_ROUTE_CONFIG[role], `Missing ROLE_ROUTE_CONFIG for ${role}`);
        assert.ok(ROLE_ROUTE_CONFIG[role].targetPath.startsWith('/staff/'));
      }
    });
  });

  describe('Uniform Navigation Terminologies (Aligned with Admin)', () => {
    it('verifies all 5 navigation items display unified labels matching Admin', () => {
      const labelMap = new Map(STAFF_NAV_ITEMS.map((item) => [item.id, item.label]));

      assert.equal(labelMap.get('pos'), 'Point of Sale');
      assert.equal(labelMap.get('compat'), 'MotoMatcher Search');
      assert.equal(labelMap.get('history'), 'Purchase History');
      assert.equal(labelMap.get('clock'), 'Punch Clock');
      assert.equal(labelMap.get('manual'), 'User Manual');
    });

    it('resolves header view title to unified labels', () => {
      assert.equal(getStaffViewTitle(''), 'Point of Sale');
      assert.equal(getStaffViewTitle('/staff'), 'Point of Sale');
      assert.equal(getStaffViewTitle('/staff/pos'), 'Point of Sale');
      assert.equal(getStaffViewTitle('/staff/compat'), 'MotoMatcher Search');
      assert.equal(getStaffViewTitle('/staff/history'), 'Purchase History');
      assert.equal(getStaffViewTitle('/staff/clock'), 'Punch Clock');
      assert.equal(getStaffViewTitle('/staff/manual'), 'User Manual');
    });
  });
});
