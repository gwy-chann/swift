import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getSecurityAuditLogsAction,
  getSecurityAuditAnomaliesAction,
  logSecurityEventAction,
  resetMemoryAuditLogs,
} from '../../admin/audit-actions.ts';
import {
  CANONICAL_SECURITY_EVENT_TYPES,
  detectSecurityAnomalies,
  isHighSeverityAnomalyEvent,
  normalizeSecurityEventType,
  resolveSecurityEventType,
  resolveTargetResource,
} from '../audit-taxonomy.ts';
import { __setTestCookie, __clearTestCookies } from '../../auth/test-cookie-jar.ts';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261208020000_security_audit_immutability_and_taxonomy.sql'
);

describe('SIAA-145 [SEC-09] Append-Only Security Audit Trail, Tamper Evidence & Anomaly Alerting', () => {
  beforeEach(async () => {
    __clearTestCookies();
    await resetMemoryAuditLogs();
  });

  afterEach(() => {
    __clearTestCookies();
  });

  describe('Scenario 1: Database Append-Only Immutability & Tamper-Evident Hash Chain Migration', () => {
    it('revokes UPDATE, DELETE, and TRUNCATE on public.security_audit_logs from PUBLIC, anon, authenticated, and swift_app', () => {
      const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

      assert.match(
        sql,
        /REVOKE\s+UPDATE,\s*DELETE,\s*TRUNCATE\s+ON\s+TABLE\s+public\.security_audit_logs\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i
      );
      assert.match(
        sql,
        /REVOKE\s+UPDATE,\s*DELETE,\s*TRUNCATE\s+ON\s+TABLE\s+public\.security_audit_logs\s+FROM\s+swift_app/i
      );
    });

    it('attaches BEFORE UPDATE OR DELETE and BEFORE TRUNCATE immutability triggers raising integrity_constraint_violation', () => {
      const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

      assert.match(sql, /BEFORE\s+UPDATE\s+OR\s+DELETE\s+ON\s+public\.security_audit_logs/i);
      assert.match(sql, /BEFORE\s+TRUNCATE\s+ON\s+public\.security_audit_logs/i);
      assert.match(sql, /ERRCODE\s*=\s*'integrity_constraint_violation'/i);
    });

    it('restricts SELECT RLS policy strictly to authenticated ADMIN users with zero USING (true)', () => {
      const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

      assert.match(sql, /DROP\s+POLICY\s+IF\s+EXISTS\s+"security_audit_logs_select_policy"\s+ON\s+public\.security_audit_logs/i);
      assert.match(
        sql,
        /CREATE\s+POLICY\s+"security_audit_logs_select_admin"[\s\S]*?FOR\s+SELECT[\s\S]*?TO\s+authenticated[\s\S]*?private\.has_any_role\(ARRAY\['admin'\]::public\.user_role\[\]\)/i
      );
      assert.doesNotMatch(sql, /USING\s*\(\s*true\s*\)/i);
    });

    it('defines tamper-evident SHA-256 hash chaining (prev_hash, entry_hash) and structured taxonomy columns', () => {
      const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

      assert.match(sql, /ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+event_type\s+TEXT/i);
      assert.match(sql, /ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+target_resource\s+TEXT/i);
      assert.match(sql, /ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+prev_hash\s+TEXT/i);
      assert.match(sql, /ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+entry_hash\s+TEXT/i);
      assert.match(sql, /BEFORE\s+INSERT\s+ON\s+public\.security_audit_logs/i);
      assert.match(sql, /sha256\(/i);
    });
  });

  describe('Scenario 2: Admin-Only Access Control & Non-Admin Denial Auditing', () => {
    it('fails closed with 401 and zero rows for unauthenticated callers and logs RBAC_DENIED', async () => {
      const result = await getSecurityAuditLogsAction();

      assert.equal(result.success, false);
      assert.equal(result.statusCode, 401);
      assert.equal(result.data, undefined);

      // Verify RBAC_DENIED was recorded by inspecting as ADMIN
      __setTestCookie('swift-session-role', 'admin');
      const adminLogs = await getSecurityAuditLogsAction({ eventType: 'RBAC_DENIED' });
      assert.equal(adminLogs.success, true);
      const denied = adminLogs.data?.find(
        (l) => l.eventType === 'RBAC_DENIED' && l.metadata?.reason === 'UNAUTHENTICATED'
      );
      assert.ok(denied, 'Expected RBAC_DENIED audit entry for unauthenticated read attempt');
      assert.equal(denied.targetResource, '/admin/logs');
    });

    for (const staffRole of ['CASHIER', 'MECHANIC', 'INVENTORY_CLERK']) {
      it(`fails closed with 403 and zero rows for ${staffRole} and logs RBAC_DENIED`, async () => {
        __setTestCookie('swift-session-role', 'staff');
        __setTestCookie('swift-session-staff-role', staffRole);

        const logsRes = await getSecurityAuditLogsAction();
        assert.equal(logsRes.success, false);
        assert.equal(logsRes.statusCode, 403);
        assert.equal(logsRes.data, undefined);

        const anomaliesRes = await getSecurityAuditAnomaliesAction();
        assert.equal(anomaliesRes.success, false);
        assert.equal(anomaliesRes.statusCode, 403);
        assert.equal(anomaliesRes.data, undefined);

        // Verify RBAC_DENIED was persisted as ADMIN
        __clearTestCookies();
        __setTestCookie('swift-session-role', 'admin');
        const adminLogs = await getSecurityAuditLogsAction({ eventType: 'RBAC_DENIED' });
        assert.equal(adminLogs.success, true);
        const denied = adminLogs.data?.find(
          (l) =>
            l.eventType === 'RBAC_DENIED' &&
            l.metadata?.reason === 'INSUFFICIENT_ROLE' &&
            l.metadata?.actor_role === staffRole
        );
        assert.ok(denied, `Expected RBAC_DENIED audit entry for ${staffRole}`);
      });
    }
  });

  describe('Scenario 3: Standardized Event Taxonomy & High-Severity Anomaly Detection', () => {
    it('supports all 7 canonical security event taxonomy codes and EXPORT_DENIED alias', () => {
      const expected = [
        'AUTH_FAILURE',
        'BRUTE_FORCE_LOCKOUT',
        'RBAC_DENIED',
        'ADMIN_ELEVATION',
        'ROLE_CHANGED',
        'DATA_EXPORT_COMPLETED',
        'DATA_EXPORT_DENIED',
      ];
      assert.deepEqual([...CANONICAL_SECURITY_EVENT_TYPES], expected);
      assert.equal(normalizeSecurityEventType('EXPORT_DENIED'), 'DATA_EXPORT_DENIED');
      assert.equal(normalizeSecurityEventType('brute_force_lockout'), 'BRUTE_FORCE_LOCKOUT');
      assert.equal(normalizeSecurityEventType('rbac_denied'), 'RBAC_DENIED');
    });

    it('surfaces repeated BRUTE_FORCE_LOCKOUT, RBAC_DENIED, and DATA_EXPORT_DENIED anomalies with actor, IP, target resource, and timestamp', async () => {
      __setTestCookie('swift-session-role', 'admin');

      await logSecurityEventAction({
        action: 'BRUTE_FORCE_LOCKOUT',
        eventType: 'BRUTE_FORCE_LOCKOUT',
        targetResource: '/api/v1/staff/kiosk-auth',
        severity: 'security_alert',
        terminalIp: 'Station-Kiosk-55',
        userEmail: 'intruder@swift.ph',
        metadata: { attempts: 6, endpoint: '/api/v1/staff/kiosk-auth' },
      });
      await logSecurityEventAction({
        action: 'BRUTE_FORCE_LOCKOUT',
        eventType: 'BRUTE_FORCE_LOCKOUT',
        targetResource: '/api/v1/staff/kiosk-auth',
        severity: 'security_alert',
        terminalIp: 'Station-Kiosk-55',
        userEmail: 'intruder@swift.ph',
        metadata: { attempts: 7, endpoint: '/api/v1/staff/kiosk-auth' },
      });
      await logSecurityEventAction({
        action: 'DATA_EXPORT_DENIED',
        eventType: 'DATA_EXPORT_DENIED',
        targetResource: '/api/v1/analytics/accounting-csv',
        severity: 'security_alert',
        terminalIp: 'Station-POS-77',
        userEmail: 'cashier@swift.ph',
        metadata: { export_type: 'accounting_csv' },
      });
      await logSecurityEventAction({
        action: 'DATA_EXPORT_DENIED',
        eventType: 'DATA_EXPORT_DENIED',
        targetResource: '/api/v1/analytics/accounting-csv',
        severity: 'security_alert',
        terminalIp: 'Station-POS-77',
        userEmail: 'cashier@swift.ph',
        metadata: { export_type: 'accounting_csv' },
      });

      const filteredLockouts = await getSecurityAuditLogsAction({ eventType: 'BRUTE_FORCE_LOCKOUT' });
      assert.equal(filteredLockouts.success, true);
      assert.equal(filteredLockouts.data?.length, 2);
      assert.equal(filteredLockouts.data?.[0].targetResource, '/api/v1/staff/kiosk-auth');
      assert.equal(filteredLockouts.data?.[0].terminalIp, 'Station-Kiosk-55');

      const anomaliesOnly = await getSecurityAuditLogsAction({ anomaliesOnly: true });
      assert.equal(anomaliesOnly.success, true);
      assert.ok((anomaliesOnly.data?.length ?? 0) >= 4);
      anomaliesOnly.data?.forEach((entry) => {
        assert.equal(isHighSeverityAnomalyEvent(entry), true);
      });

      const alertsRes = await getSecurityAuditAnomaliesAction({ repeatThreshold: 2 });
      assert.equal(alertsRes.success, true);
      const alerts = alertsRes.data ?? [];
      assert.ok(alerts.some((a) => a.eventType === 'BRUTE_FORCE_LOCKOUT' && a.count === 2));
      assert.ok(alerts.some((a) => a.eventType === 'DATA_EXPORT_DENIED' && a.count === 2));

      const lockoutAlert = alerts.find((a) => a.eventType === 'BRUTE_FORCE_LOCKOUT')!;
      assert.ok(lockoutAlert.actors.includes('intruder@swift.ph'));
      assert.ok(lockoutAlert.terminalIps.includes('Station-Kiosk-55'));
      assert.ok(lockoutAlert.targetResources.includes('/api/v1/staff/kiosk-auth'));
      assert.ok(lockoutAlert.latestTimestamp.length > 0);

      // Direct pure function check
      const pureAlerts = detectSecurityAnomalies(filteredLockouts.data ?? [], { repeatThreshold: 2 });
      assert.equal(pureAlerts.length, 1);
      assert.equal(resolveSecurityEventType(filteredLockouts.data![0]), 'BRUTE_FORCE_LOCKOUT');
      assert.equal(resolveTargetResource(filteredLockouts.data![0]), '/api/v1/staff/kiosk-auth');
    });
  });
});
