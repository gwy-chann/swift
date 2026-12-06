import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyStaffPinAction,
  fetchStaffShiftAction,
} from '../actions.ts';
import {
  PunchStore,
} from '../../store/punch-store.ts';
import {
  StaffKioskProfileSchema,
  FetchStaffShiftResultSchema,
} from '../../contracts/kiosk-session-permissions.ts';

describe('Kiosk Session Role Resolution', () => {
  const CARLOS_ADMIN_ID = '00000000-0000-0000-0000-000000000001';
  const MIKE_CASHIER_ID = '00000000-0000-0000-0000-000000000002';
  const DANTE_MECHANIC_ID = '00000000-0000-0000-0000-000000000003';
  const RICO_CLERK_ID = '00000000-0000-0000-0000-000000000004';

  describe('verifyStaffPinAction Role Hydration', () => {
    it('authenticates Admin Carlos and hydrates admin role', async () => {
      const res = await verifyStaffPinAction(CARLOS_ADMIN_ID, '8888');
      assert.equal(res.success, true);
      assert.ok(res.profile);
      assert.equal(res.profile.role, 'admin');
    });

    it('authenticates Inventory Clerk Rico and hydrates inventory_clerk role', async () => {
      const res = await verifyStaffPinAction(RICO_CLERK_ID, '3333');
      assert.equal(res.success, true);
      assert.ok(res.profile);
      assert.equal(res.profile.role, 'inventory_clerk');
    });

    it('authenticates Cashier Mike and hydrates cashier role', async () => {
      const res = await verifyStaffPinAction(MIKE_CASHIER_ID, '1234');
      assert.equal(res.success, true);
      assert.ok(res.profile);
      assert.equal(res.profile.role, 'cashier');
    });
  });

  describe('fetchStaffShiftAction Role Resolution', () => {
    it('fetches profile and role for cashier', async () => {
      const res = await fetchStaffShiftAction(MIKE_CASHIER_ID);
      assert.equal(res.success, true);
      assert.ok(res.profile);
      assert.equal(res.profile.id, MIKE_CASHIER_ID);
      assert.equal(res.profile.role, 'cashier');
    });

    it('fetches profile and role for inventory clerk', async () => {
      const res = await fetchStaffShiftAction(RICO_CLERK_ID);
      assert.equal(res.success, true);
      assert.ok(res.profile);
      assert.equal(res.profile.role, 'inventory_clerk');
    });
  });

  describe('PunchStore Role State & Sync', () => {
    it('updates currentStaffRole when switching staff profile', () => {
      const store = new PunchStore();

      store.switchStaff({
        id: RICO_CLERK_ID,
        name: 'Rico Santos',
        role: 'inventory_clerk',
      });

      let state = store.getState();
      assert.equal(state.currentStaff, 'Rico Santos');
      assert.equal(state.currentStaffRole, 'inventory_clerk');
      assert.equal(state.staffSessions[RICO_CLERK_ID]?.role, 'inventory_clerk');

      store.switchStaff({
        id: MIKE_CASHIER_ID,
        name: 'Mike Morales',
        role: 'cashier',
      });

      state = store.getState();
      assert.equal(state.currentStaff, 'Mike Morales');
      assert.equal(state.currentStaffRole, 'cashier');
    });

    it('syncs updated staff role in active session', () => {
      const store = new PunchStore();

      store.switchStaff({
        id: MIKE_CASHIER_ID,
        name: 'Mike Morales',
        role: 'cashier',
      });

      assert.equal(store.getState().currentStaffRole, 'cashier');

      store.syncStaffRole(MIKE_CASHIER_ID, 'admin');

      assert.equal(store.getState().currentStaffRole, 'admin');
      assert.equal(store.getState().staffSessions[MIKE_CASHIER_ID]?.role, 'admin');
    });
  });

  describe('Contract Validation Schemas', () => {
    it('validates StaffKioskProfileSchema with valid profile payload', () => {
      const parsed = StaffKioskProfileSchema.parse({
        id: DANTE_MECHANIC_ID,
        name: 'Dante Reyes',
        email: 'mechanic1@swift.local',
        role: 'mechanic',
        roleDisplay: 'Mechanic',
        avatarInitials: 'DR',
      });
      assert.equal(parsed.id, DANTE_MECHANIC_ID);
      assert.equal(parsed.role, 'mechanic');
    });

    it('validates FetchStaffShiftResultSchema with valid payload', () => {
      const payload = {
        success: true,
        shift: null,
      };
      const parsed = FetchStaffShiftResultSchema.parse(payload);
      assert.equal(parsed.success, true);
    });
  });
});
