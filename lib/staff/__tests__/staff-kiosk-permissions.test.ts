import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyStaffPinAction,
  fetchStaffShiftAction,
} from '../actions.ts';
import { PunchStore } from '../../store/punch-store.ts';
import {
  StaffKioskProfileSchema,
  FetchStaffShiftResultSchema,
} from '../../contracts/kiosk-session-permissions.ts';

describe('Kiosk Session Role Resolution (Admin & Cashier)', () => {
  const CARLOS_ADMIN_ID = '00000000-0000-0000-0000-000000000001';
  const MIKE_CASHIER_ID = '00000000-0000-0000-0000-000000000002';

  describe('verifyStaffPinAction Role Hydration', () => {
    it('authenticates Admin Carlos and hydrates admin role', async () => {
      const res = await verifyStaffPinAction(CARLOS_ADMIN_ID, '8888');
      assert.equal(res.success, true);
      assert.ok(res.profile);
      assert.equal(res.profile.role, 'admin');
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

    it('fetches profile and role for admin', async () => {
      const res = await fetchStaffShiftAction(CARLOS_ADMIN_ID);
      assert.equal(res.success, true);
      assert.ok(res.profile);
      assert.equal(res.profile.role, 'admin');
    });
  });

  describe('PunchStore Role State & Sync', () => {
    it('updates currentStaffRole when switching staff profile', () => {
      const store = new PunchStore();

      store.switchStaff({
        id: CARLOS_ADMIN_ID,
        name: 'Carlos Rodriguez',
        role: 'admin',
      });

      let state = store.getState();
      assert.equal(state.currentStaff, 'Carlos Rodriguez');
      assert.equal(state.currentStaffRole, 'admin');
      assert.equal(state.staffSessions[CARLOS_ADMIN_ID]?.role, 'admin');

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
    it('validates StaffKioskProfileSchema with valid cashier payload', () => {
      const parsed = StaffKioskProfileSchema.parse({
        id: MIKE_CASHIER_ID,
        name: 'Mike Morales',
        email: 'cashier@swift.local',
        role: 'cashier',
        roleDisplay: 'Cashier',
        avatarInitials: 'MM',
      });
      assert.equal(parsed.id, MIKE_CASHIER_ID);
      assert.equal(parsed.role, 'cashier');
    });

    it('validates FetchStaffShiftResultSchema with valid payload', () => {
      const parsed = FetchStaffShiftResultSchema.parse({
        success: true,
        shift: null,
      });
      assert.equal(parsed.success, true);
    });
  });
});
