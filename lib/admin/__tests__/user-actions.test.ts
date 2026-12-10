import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  listStaffUsersAction,
  provisionStaffUserAction,
  updateStaffUserAction,
  toggleUserStatusAction,
  resetInMemoryStaffUsers,
  getStaffUserRole,
} from '../user-actions.ts';
import { authenticateUserAction } from '../../auth/actions.ts';
import { fetchStaffShiftAction } from '../../staff/actions.ts';
import {
  DbUserRoleSchema,
  UpdateStaffUserSchema,
} from '../../contracts/user-management.ts';
import { mapDbRoleToDisplay } from '../../types/auth.ts';
import { clearTestStore } from '../../supabase/server.ts';

describe('Role-Based Staff Account Provisioning & Management (Admin & Cashier)', () => {
  beforeEach(async () => {
    clearTestStore();
    await resetInMemoryStaffUsers();
  });

  describe('Scenario 1: User Roles Enum & Display Mapping', () => {
    it('accepts strictly admin and cashier as valid DbUserRole values', () => {
      for (const role of ['admin', 'cashier']) {
        const parsed = DbUserRoleSchema.safeParse(role);
        assert.equal(parsed.success, true, `Role '${role}' should be valid`);
      }

      for (const removed of ['mechanic', 'inventory_clerk', 'staff', 'super_owner']) {
        const invalid = DbUserRoleSchema.safeParse(removed);
        assert.equal(invalid.success, false, `Role '${removed}' must be rejected`);
      }
    });

    it('maps roles to human-readable display labels', () => {
      assert.equal(mapDbRoleToDisplay('admin'), 'Admin');
      assert.equal(mapDbRoleToDisplay('cashier'), 'Cashier');
    });

    it('lists baseline staff profiles (Admin and Cashier)', async () => {
      const users = await listStaffUsersAction();
      assert.ok(users.length >= 2);

      const admin = users.find((u) => u.email === 'admin@swift.local');
      const cashier = users.find((u) => u.email === 'cashier@swift.local');
      assert.equal(admin?.role, 'admin');
      assert.equal(cashier?.role, 'cashier');
    });
  });

  describe('Scenario 2: Admin Profile Management & Self-Lockout Prevention', () => {
    it('prevents an administrator from deactivating their own account (self-lockout guard)', async () => {
      const adminId = '00000000-0000-0000-0000-000000000001';
      const result = await toggleUserStatusAction(adminId, 'Inactive', adminId, 'admin');

      assert.equal(result.success, false);
      assert.equal(result.code, 'SELF_LOCKOUT_PREVENTED');
      assert.match(result.error || '', /self-lockout or deactivation is prohibited/i);
    });

    it('prevents any admin from setting the main admin (EMP-001) inactive', async () => {
      const mainAdminId = '00000000-0000-0000-0000-000000000001';
      const anotherAdminId = '00000000-0000-0000-0000-000000000099';
      const result = await toggleUserStatusAction(mainAdminId, 'Inactive', anotherAdminId, 'admin');

      assert.equal(result.success, false);
      assert.equal(result.code, 'SELF_LOCKOUT_PREVENTED');
      assert.match(result.error || '', /main admin account cannot be set inactive/i);
    });

    it('permits an administrator to toggle status for another staff member', async () => {
      const adminId = '00000000-0000-0000-0000-000000000001';
      const cashierId = '00000000-0000-0000-0000-000000000002';

      const result = await toggleUserStatusAction(cashierId, 'Inactive', adminId, 'admin');
      assert.equal(result.success, true);
      assert.equal(result.data?.status, 'Inactive');

      const reactivate = await toggleUserStatusAction(cashierId, 'Active', adminId, 'admin');
      assert.equal(reactivate.success, true);
      assert.equal(reactivate.data?.status, 'Active');
    });
  });

  describe('Scenario 3: Staff User Provisioning Server Action', () => {
    it('successfully provisions a new cashier user', async () => {
      const payload = {
        fullName: 'Elena Vance',
        email: 'elena.vance@swift.local',
        role: 'cashier' as const,
      };

      const result = await provisionStaffUserAction(payload, 'admin');
      assert.equal(result.success, true);
      assert.equal(result.data?.fullName, 'Elena Vance');
      assert.equal(result.data?.email, 'elena.vance@swift.local');
      assert.equal(result.data?.role, 'cashier');
      assert.equal(result.data?.roleDisplay, 'Cashier');
      assert.equal(result.data?.status, 'Active');
    });

    it('rejects duplicate email collision (case-insensitive)', async () => {
      const result = await provisionStaffUserAction(
        {
          fullName: 'Duplicate Carlos',
          email: 'ADMIN@swift.local',
          role: 'cashier' as const,
        },
        'admin'
      );
      assert.equal(result.success, false);
      assert.equal(result.code, 'DUPLICATE_EMAIL');
    });

    it('rejects names containing special characters or numbers', async () => {
      for (const badName of ['g8..?', 'John@Doe', 'Maria123', 'Test! User']) {
        const result = await provisionStaffUserAction(
          {
            fullName: badName,
            email: 'valid.user@swift.local',
            role: 'cashier' as const,
          },
          'admin'
        );
        assert.equal(result.success, false, `Expected '${badName}' to be rejected`);
        assert.equal(result.code, 'VALIDATION_ERROR');
      }
    });

    it('automatically formats lowercase names to Title Case when saving', async () => {
      const result = await provisionStaffUserAction(
        {
          fullName: 'lizbeth tabuena',
          email: 'lizbeth@swift.local',
          role: 'cashier' as const,
        },
        'admin'
      );
      assert.equal(result.success, true);
      assert.equal(result.data?.fullName, 'Lizbeth Tabuena');

      const updated = await updateStaffUserAction(
        {
          userId: result.data!.id,
          fullName: 'lizbeth  marie   tabuena',
        },
        'admin'
      );
      assert.equal(updated.success, true);
      assert.equal(updated.data?.fullName, 'Lizbeth Marie Tabuena');
    });
  });

  describe('Scenario 4: Update Staff User & Self-Demotion Guard', () => {
    it('validates UpdateStaffUserSchema contracts', () => {
      const parsed = UpdateStaffUserSchema.safeParse({
        userId: '00000000-0000-0000-0000-000000000002',
        fullName: 'Maria Santos',
        role: 'cashier',
      });
      assert.equal(parsed.success, true);
    });

    it('successfully updates employee name and role via updateStaffUserAction', async () => {
      const provisioned = await provisionStaffUserAction(
        {
          fullName: 'Maria Santos',
          email: 'maria.santos@swift.local',
          role: 'cashier',
        },
        'admin'
      );
      assert.equal(provisioned.success, true);
      const targetId = provisioned.data!.id;

      const result = await updateStaffUserAction(
        {
          userId: targetId,
          fullName: 'Maria Clara Santos',
          role: 'admin',
        },
        'admin'
      );

      assert.equal(result.success, true);
      assert.equal(result.data?.fullName, 'Maria Clara Santos');
      assert.equal(result.data?.role, 'admin');
      assert.equal(result.data?.roleDisplay, 'Admin');
    });

    it('prevents an active administrator from demoting their own admin role', async () => {
      const adminId = '00000000-0000-0000-0000-000000000001';
      const result = await updateStaffUserAction(
        {
          userId: adminId,
          role: 'cashier',
        },
        'admin',
        adminId
      );

      assert.equal(result.success, false);
      assert.equal(result.code, 'SELF_LOCKOUT_PREVENTED');
    });
  });

  describe('Employee ID & Auth Consistency', () => {
    it('auto-generates next sequential employee ID when omitted', async () => {
      const result = await provisionStaffUserAction(
        {
          email: 'new.cashier@swift.local',
          fullName: 'New Cashier',
          role: 'cashier',
        },
        'admin'
      );

      assert.equal(result.success, true);
      assert.equal(result.data?.employeeId, 'EMP-003');
    });

    it('routes cashier login directly to /staff/pos and reflects role in shift action', async () => {
      const mikeId = '00000000-0000-0000-0000-000000000002';
      const role = await getStaffUserRole(mikeId);
      assert.equal(role, 'cashier');

      const authResult = await authenticateUserAction({
        email: 'cashier@swift.local',
        password: 'staff123',
        selectedRole: 'staff',
        rememberTerminal: false,
      });
      assert.equal(authResult.success, true);
      assert.equal(authResult.redirectTo, '/staff/pos');

      const shiftResult = await fetchStaffShiftAction(mikeId);
      assert.equal(shiftResult.success, true);
      assert.equal(shiftResult.profile?.role, 'cashier');
    });
  });
});
