import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  provisionStaffUserAction,
  listStaffUsersAction,
  resetInMemoryStaffUsers,
} from '../user-actions.ts';
import { getSecurityAuditLogsAction } from '../audit-actions.ts';
import { __setTestCookie, __clearTestCookies } from '../../auth/test-cookie-jar.ts';

describe('Restrict Staff Provisioning Strictly to Cashier', () => {
  beforeEach(async () => {
    __clearTestCookies();
    __setTestCookie('swift-session-role', 'admin');
    await resetInMemoryStaffUsers();
  });

  afterEach(() => {
    __clearTestCookies();
  });

  describe('Scenario 1: Provisioning a staff member with Cashier role', () => {
    it('successfully provisions a staff member with Cashier role', async () => {
      const payload = {
        fullName: 'Jane Cashier',
        email: 'jane.cashier@swift.local',
        role: 'cashier' as const,
      };

      const result = await provisionStaffUserAction(payload, 'admin');
      assert.equal(result.success, true);
      assert.equal(result.data?.fullName, 'Jane Cashier');
      assert.equal(result.data?.email, 'jane.cashier@swift.local');
      assert.equal(result.data?.role, 'cashier');
      assert.equal(result.data?.roleDisplay, 'Cashier');
      assert.equal(result.data?.status, 'Active');

      const allUsers = await listStaffUsersAction();
      const found = allUsers.find((u) => u.email === 'jane.cashier@swift.local');
      assert.ok(found, 'Cashier user must appear in ledger');
      assert.equal(found.role, 'cashier');
    });
  });

  describe('Scenario 2: Backend rejection of unapproved roles', () => {
    it('rejects provisioning attempt with "admin" role and records security audit entry', async () => {
      const payload = {
        fullName: 'Unauthorized Admin Attempt',
        email: 'fake.admin@swift.local',
        role: 'admin',
      };

      const result = await provisionStaffUserAction(payload, 'admin');
      assert.equal(result.success, false);
      assert.equal(result.code, 'VALIDATION_ERROR');
      assert.match(result.error || '', /Cashier \(cashier\)/i);

      const logs = await getSecurityAuditLogsAction({ severity: 'warning' });
      const auditEntry = logs.data?.find((l) =>
        l.action.includes('unapproved role: admin')
      );
      assert.ok(auditEntry, 'Security audit log entry must record the rejected unapproved role');
      assert.equal(auditEntry.severity, 'warning');
    });

    it('rejects provisioning attempt with removed "mechanic" or "inventory_clerk" roles', async () => {
      for (const removedRole of ['mechanic', 'inventory_clerk', 'staff']) {
        const result = await provisionStaffUserAction(
          {
            fullName: 'Removed Role User',
            email: `${removedRole}@swift.local`,
            role: removedRole,
          },
          'admin'
        );
        assert.equal(result.success, false);
        assert.equal(result.code, 'VALIDATION_ERROR');
      }
    });
  });

  describe('Scenario 3: Non-Admin Caller Authorization Guard', () => {
    it('rejects provisioning when called by non-admin with UNAUTHORIZED', async () => {
      const payload = {
        fullName: 'Valid Name',
        email: 'valid.cashier@swift.local',
        role: 'cashier' as const,
      };

      const result = await provisionStaffUserAction(payload, 'cashier');
      assert.equal(result.success, false);
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.match(result.error || '', /admin privileges required/i);
    });
  });
});
