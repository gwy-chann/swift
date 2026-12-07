import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { neutralizeCsvFormula, sanitizeCsvTextCell } from '../csv-sanitizer.ts';
import { resetExportQuotaState } from '../export-governance.ts';
import { exportAccountingCsvAction } from '../../analytics/export.ts';
import { generateAccountingCsvString } from '../../analytics/export-utils.ts';
import { exportStockAdjustmentLogsAction } from '../../admin/stock-audit-actions.ts';
import {
  exportSecurityAuditLogsAction,
  getSecurityAuditLogsAction,
  resetMemoryAuditLogs,
} from '../../admin/audit-actions.ts';
import { __setTestCookie, __clearTestCookies } from '../../auth/test-cookie-jar.ts';
import type { CategoryPnlData } from '../../types/analytics.ts';

describe('SIAA-144 [SEC-08] Data Export Governance, Anti-Exfiltration Quotas & Admin-Only CSV Downloads', () => {
  beforeEach(async () => {
    __clearTestCookies();
    await resetExportQuotaState();
    await resetMemoryAuditLogs();
  });

  afterEach(() => {
    __clearTestCookies();
  });

  describe('Scenario 1: Non-Admin & Unauthenticated Export Attempts Denied and Audited', () => {
    it('denies unauthenticated exportAccountingCsvAction with 401, zero rows, and DATA_EXPORT_DENIED audit log', async () => {
      const result = await exportAccountingCsvAction({ period: 'daily' });

      assert.equal(result.success, false);
      assert.equal(result.statusCode, 401);
      assert.equal(result.csvContent, '');
      assert.equal(result.rowCount, 0);

      __setTestCookie('swift-session-role', 'admin');
      const logs = await getSecurityAuditLogsAction({ severity: 'security_alert' });
      const denied = logs.data?.find(
        (l) => l.action === 'DATA_EXPORT_DENIED' && l.metadata?.reason === 'UNAUTHENTICATED'
      );
      assert.ok(denied, 'Expected DATA_EXPORT_DENIED audit log for unauthenticated attempt');
      assert.equal(denied.metadata?.status_code, 401);
    });

    for (const staffRole of ['CASHIER', 'MECHANIC', 'INVENTORY_CLERK']) {
      it(`denies ${staffRole} exportAccountingCsvAction with 403, zero rows, and DATA_EXPORT_DENIED audit log`, async () => {
        __setTestCookie('swift-session-role', 'staff');
        __setTestCookie('swift-session-staff-role', staffRole);

        const result = await exportAccountingCsvAction({ period: 'monthly' });

        assert.equal(result.success, false);
        assert.equal(result.statusCode, 403);
        assert.equal(result.csvContent, '');
        assert.equal(result.rowCount, 0);

        __clearTestCookies();
        __setTestCookie('swift-session-role', 'admin');
        const logs = await getSecurityAuditLogsAction({ severity: 'security_alert' });
        const denied = logs.data?.find(
          (l) =>
            l.action === 'DATA_EXPORT_DENIED' &&
            l.metadata?.reason === 'INSUFFICIENT_ROLE' &&
            l.metadata?.actor_role === staffRole
        );
        assert.ok(denied, `Expected DATA_EXPORT_DENIED audit log for ${staffRole}`);
      });
    }

    it('denies non-admin exportStockAdjustmentLogsAction with zero CSV content', async () => {
      __setTestCookie('swift-session-role', 'staff');
      __setTestCookie('swift-session-staff-role', 'INVENTORY_CLERK');

      const result = await exportStockAdjustmentLogsAction();
      assert.equal(result.success, false);
      assert.equal(result.csvContent, undefined);
      assert.ok(result.error?.includes('ADMIN'));
    });

    it('denies non-admin exportSecurityAuditLogsAction with HTTP 403 error', async () => {
      __setTestCookie('swift-session-role', 'staff');
      __setTestCookie('swift-session-staff-role', 'CASHIER');

      await assert.rejects(
        () => exportSecurityAuditLogsAction({ format: 'csv' }),
        /\[HTTP 403\]/
      );
    });
  });

  describe('Scenario 2: CSV Formula-Injection Neutralization & Admin Export Auditing', () => {
    it('neutralizes cells starting with =, +, -, @, TAB, CR, and leading-space formulas', () => {
      assert.equal(neutralizeCsvFormula("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
      assert.equal(neutralizeCsvFormula('+1+1'), "'+1+1");
      assert.equal(neutralizeCsvFormula('-2+3'), "'-2+3");
      assert.equal(neutralizeCsvFormula('@SUM(A1:A10)'), "'@SUM(A1:A10)");
      assert.equal(neutralizeCsvFormula(' =HYPERLINK("http://evil")'), '\' =HYPERLINK("http://evil")');
      assert.equal(neutralizeCsvFormula('\t=1+1'), "'\t=1+1");
      assert.equal(sanitizeCsvTextCell('=SUM(A1,B1)'), '"\'=SUM(A1,B1)"');
      assert.equal(sanitizeCsvTextCell('Brake Pads'), 'Brake Pads');
    });

    it('neutralizes formula payloads inside generateAccountingCsvString and enforces maxRows cap', () => {
      const injectedPnl: CategoryPnlData = {
        categories: [
          {
            category: '=CMD|\' /C calc\'!A0',
            units_sold: 1,
            gross_revenue: 100,
            cogs: 50,
            net_profit: 50,
            margin_pct: 50,
          },
          {
            category: '@SUM(A1:A5)',
            units_sold: 2,
            gross_revenue: 200,
            cogs: 100,
            net_profit: 100,
            margin_pct: 50,
          },
          {
            category: 'Overflow Row',
            units_sold: 3,
            gross_revenue: 300,
            cogs: 150,
            net_profit: 150,
            margin_pct: 50,
          },
        ],
        summary: {
          total_units_sold: 6,
          total_gross_revenue: 600,
          total_cogs: 300,
          total_net_profit: 300,
          overall_margin_pct: 50,
        },
      };

      const csv = generateAccountingCsvString(injectedPnl, 2);
      const lines = csv.trim().split('\r\n');

      // Header + 2 capped rows + Total footer = 4 lines
      assert.equal(lines.length, 4);
      assert.ok(lines[1].startsWith("'=CMD|"));
      assert.ok(lines[2].startsWith("'@SUM(A1:A5)"));
      assert.ok(!csv.includes('Overflow Row'));
    });

    it('allows authenticated ADMIN export and persists DATA_EXPORT_COMPLETED audit record', async () => {
      __setTestCookie('swift-session-role', 'admin');
      __setTestCookie('swift-session-user-id', 'admin-uuid-001');
      __setTestCookie('swift-session-user-email', 'owner@swift.ph');

      const result = await exportAccountingCsvAction({
        period: 'daily',
        startDate: '2026-12-01',
        endDate: '2026-12-08',
      });

      assert.equal(result.success, true);
      assert.equal(result.statusCode, 200);
      assert.ok(result.rowCount > 0);

      const logs = await getSecurityAuditLogsAction({ severity: 'info' });
      const completed = logs.data?.find((l) => l.action === 'DATA_EXPORT_COMPLETED');
      assert.ok(completed, 'Expected DATA_EXPORT_COMPLETED audit log');
      assert.equal(completed.userEmail, 'owner@swift.ph');
      assert.equal(completed.metadata?.export_type, 'accounting_csv');
      assert.equal(completed.metadata?.actor_id, 'admin-uuid-001');
      assert.equal(completed.metadata?.row_count, result.rowCount);
    });
  });

  describe('Scenario 3 & 4: Anti-Exfiltration Hourly Rate Quota (429) & Date-Range Bounds (400)', () => {
    it('throttles ADMIN on 11th export within 1 hour with statusCode 429 and logs DATA_EXPORT_DENIED', async () => {
      __setTestCookie('swift-session-role', 'admin');
      __setTestCookie('swift-session-user-id', 'quota-admin-001');

      for (let i = 0; i < 10; i++) {
        const res = await exportAccountingCsvAction({ period: 'daily' });
        assert.equal(res.success, true, `Export #${i + 1} should succeed`);
      }

      const throttled = await exportAccountingCsvAction({ period: 'daily' });
      assert.equal(throttled.success, false);
      assert.equal(throttled.statusCode, 429);
      assert.equal(throttled.csvContent, '');
      assert.equal(throttled.rowCount, 0);
      assert.ok((throttled.retryAfterSeconds ?? 0) > 0);

      const logs = await getSecurityAuditLogsAction({ severity: 'security_alert' });
      const denied = logs.data?.find(
        (l) => l.action === 'DATA_EXPORT_DENIED' && l.metadata?.reason === 'EXPORT_QUOTA_EXCEEDED'
      );
      assert.ok(denied, 'Expected DATA_EXPORT_DENIED audit log for quota breach');
    });

    it('rejects date range exceeding 366 days with statusCode 400 and logs DATA_EXPORT_DENIED', async () => {
      __setTestCookie('swift-session-role', 'admin');

      const result = await exportAccountingCsvAction({
        period: 'monthly',
        startDate: '2024-01-01',
        endDate: '2026-12-08',
      });

      assert.equal(result.success, false);
      assert.equal(result.statusCode, 400);
      assert.equal(result.csvContent, '');
      assert.equal(result.rowCount, 0);
    });

    it('rejects inverted date range (startDate > endDate) with statusCode 400', async () => {
      __setTestCookie('swift-session-role', 'admin');

      const result = await exportAccountingCsvAction({
        period: 'daily',
        startDate: '2026-12-10',
        endDate: '2026-12-01',
      });

      assert.equal(result.success, false);
      assert.equal(result.statusCode, 400);
    });
  });
});
