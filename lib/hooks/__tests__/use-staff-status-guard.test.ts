import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isDeactivatedStatus,
  shouldTriggerAutoLogout,
} from '../use-staff-status-guard.ts';

describe('Staff Auto-Logout Status Guard Helpers', () => {
  it('identifies Inactive and Suspended statuses as deactivated', () => {
    assert.equal(isDeactivatedStatus('Inactive'), true);
    assert.equal(isDeactivatedStatus('Suspended'), true);
    assert.equal(isDeactivatedStatus('Active'), false);
    assert.equal(isDeactivatedStatus(undefined), false);
    assert.equal(isDeactivatedStatus(null), false);
  });

  it('triggers auto-logout with inactive notice when session status reports inactive', () => {
    const res1 = shouldTriggerAutoLogout({
      active: false,
      status: 'Inactive',
      reason: 'inactive',
    });
    assert.equal(res1.shouldLogout, true);
    assert.equal(res1.notice, 'inactive');

    const res2 = shouldTriggerAutoLogout({
      active: false,
      status: 'Suspended',
    });
    assert.equal(res2.shouldLogout, true);
    assert.equal(res2.notice, 'inactive');
  });

  it('triggers auto-logout with role_updated notice when session status reports role_updated', () => {
    const res = shouldTriggerAutoLogout({
      active: false,
      status: 'RoleUpdated',
      reason: 'role_updated',
    });
    assert.equal(res.shouldLogout, true);
    assert.equal(res.notice, 'role_updated');
  });

  it('does not trigger auto-logout when account is Active or response is missing', () => {
    assert.equal(
      shouldTriggerAutoLogout({ active: true, status: 'Active' }).shouldLogout,
      false
    );
    assert.equal(shouldTriggerAutoLogout(null).shouldLogout, false);
    assert.equal(shouldTriggerAutoLogout(undefined).shouldLogout, false);
  });
});
