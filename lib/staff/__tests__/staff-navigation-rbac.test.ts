import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAFF_NAV_ITEMS,
  filterNavItemsByRole,
  getRolePrimaryRoute,
  getStaffViewTitle,
  ROLE_ROUTE_CONFIG,
} from '../navigation.ts';

describe('Staff Terminal Role-Aware Navigation & RBAC (SIAA-85)', () => {
  describe('filterNavItemsByRole', () => {
    it('filters navigation items for Mechanic to clock, compat, search, work-orders, and manual', () => {
      const filtered = filterNavItemsByRole(STAFF_NAV_ITEMS, 'mechanic');
      const ids = filtered.map((item) => item.id);

      assert.deepEqual(ids.sort(), ['clock', 'compat', 'manual', 'search', 'work-orders'].sort());
      assert.ok(!ids.includes('pos'), 'Fast-Lane POS must be hidden for mechanic');
      assert.ok(!ids.includes('history'), 'Purchase History must be hidden for mechanic');
      assert.ok(!ids.includes('pricecheck'), 'Item Code Price Check must be hidden for mechanic');
    });

    it('filters navigation items for Inventory Clerk to clock, search, pricecheck, and manual', () => {
      const filtered = filterNavItemsByRole(STAFF_NAV_ITEMS, 'inventory_clerk');
      const ids = filtered.map((item) => item.id);

      assert.deepEqual(ids.sort(), ['clock', 'manual', 'pricecheck', 'search'].sort());
      assert.ok(!ids.includes('pos'), 'Fast-Lane POS must be hidden for inventory clerk');
      assert.ok(!ids.includes('history'), 'Purchase History must be hidden for inventory clerk');
      assert.ok(!ids.includes('compat'), 'Model Fitment Search must be hidden for inventory clerk');
      assert.ok(!ids.includes('work-orders'), 'Work Order Queue must be hidden for inventory clerk');
    });

    it('filters navigation items for Cashier to pos, search, compat, history, clock, and manual (hiding pricecheck and work-orders)', () => {
      const filtered = filterNavItemsByRole(STAFF_NAV_ITEMS, 'cashier');
      const ids = filtered.map((item) => item.id);

      assert.deepEqual(ids.sort(), ['clock', 'compat', 'history', 'manual', 'pos', 'search'].sort());
      assert.ok(!ids.includes('pricecheck'), 'Item Code Price Check must be hidden for cashier');
      assert.ok(!ids.includes('work-orders'), 'Work Order Queue must be hidden for cashier');
    });

    it('renders all 8 navigation items for Admin including work-orders and manual', () => {
      const filtered = filterNavItemsByRole(STAFF_NAV_ITEMS, 'admin');
      const ids = filtered.map((item) => item.id);
      assert.equal(filtered.length, 8);
      assert.ok(ids.includes('work-orders'));
      assert.ok(ids.includes('manual'));
    });

    it('returns all items when role is undefined or empty', () => {
      const filteredUndefined = filterNavItemsByRole(STAFF_NAV_ITEMS, undefined);
      assert.equal(filteredUndefined.length, STAFF_NAV_ITEMS.length);

      const filteredEmpty = filterNavItemsByRole(STAFF_NAV_ITEMS, '');
      assert.equal(filteredEmpty.length, STAFF_NAV_ITEMS.length);
    });

    it('handles case-insensitive roles correctly (e.g. "Mechanic", "INVENTORY_CLERK")', () => {
      const mechanicMixed = filterNavItemsByRole(STAFF_NAV_ITEMS, 'Mechanic');
      assert.deepEqual(
        mechanicMixed.map((i) => i.id).sort(),
        ['clock', 'compat', 'manual', 'search', 'work-orders'].sort()
      );

      const clerkUpper = filterNavItemsByRole(STAFF_NAV_ITEMS, 'INVENTORY_CLERK');
      assert.deepEqual(
        clerkUpper.map((i) => i.id).sort(),
        ['clock', 'manual', 'pricecheck', 'search'].sort()
      );
    });
  });

  describe('getRolePrimaryRoute', () => {
    it('redirects Mechanic to /staff/work-orders with repair jobs explanation', () => {
      const routeInfo = getRolePrimaryRoute('mechanic');
      assert.equal(routeInfo.targetPath, '/staff/work-orders');
      assert.equal(routeInfo.isAuthorizedForPos, false);
      assert.equal(
        routeInfo.notificationMessage,
        'Redirected: Your profile is scoped to active workshop repairs.'
      );
    });

    it('redirects Inventory Clerk to /staff/search with parts catalog and shelf location explanation', () => {
      const routeInfo = getRolePrimaryRoute('inventory_clerk');
      assert.equal(routeInfo.targetPath, '/staff/search');
      assert.equal(routeInfo.isAuthorizedForPos, false);
      assert.equal(
        routeInfo.notificationMessage,
        'Redirected: Your profile is scoped to inventory and stock tools.'
      );
    });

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
    it('contains configuration for all canonical DbUserRoles', () => {
      const roles = ['admin', 'cashier', 'mechanic', 'inventory_clerk', 'staff'] as const;
      for (const role of roles) {
        assert.ok(ROLE_ROUTE_CONFIG[role], `Missing ROLE_ROUTE_CONFIG for ${role}`);
        assert.ok(ROLE_ROUTE_CONFIG[role].targetPath.startsWith('/staff/'));
      }
    });
  });

  describe('Uniform Navigation Terminologies (Aligned with Admin)', () => {
    it('verifies all 8 navigation items display unified labels matching Admin', () => {
      const labelMap = new Map(STAFF_NAV_ITEMS.map((item) => [item.id, item.label]));

      assert.equal(labelMap.get('pos'), 'Point of Sale');
      assert.equal(labelMap.get('work-orders'), 'Workshop Repairs');
      assert.equal(labelMap.get('search'), 'Inventory & Stock');
      assert.equal(labelMap.get('compat'), 'MotoMatcher Search');
      assert.equal(labelMap.get('pricecheck'), 'Pricing & Labor Rates');
      assert.equal(labelMap.get('history'), 'Purchase History');
      assert.equal(labelMap.get('clock'), 'Punch Clock');
      assert.equal(labelMap.get('manual'), 'User Manual');
    });

    it('resolves header view title to unified labels', () => {
      assert.equal(getStaffViewTitle(''), 'Point of Sale');
      assert.equal(getStaffViewTitle('/staff'), 'Point of Sale');
      assert.equal(getStaffViewTitle('/staff/pos'), 'Point of Sale');
      assert.equal(getStaffViewTitle('/staff/work-orders'), 'Workshop Repairs');
      assert.equal(getStaffViewTitle('/staff/search'), 'Inventory & Stock');
      assert.equal(getStaffViewTitle('/staff/compat'), 'MotoMatcher Search');
      assert.equal(getStaffViewTitle('/staff/pricecheck'), 'Pricing & Labor Rates');
      assert.equal(getStaffViewTitle('/staff/history'), 'Purchase History');
      assert.equal(getStaffViewTitle('/staff/clock'), 'Punch Clock');
      assert.equal(getStaffViewTitle('/staff/manual'), 'User Manual');
    });
  });
});
