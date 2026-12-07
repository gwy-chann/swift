import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  RPC_SECURITY_MANIFEST,
  TABLE_RLS_MANIFEST,
} from '../rls-policy-manifest.ts';
import {
  SECURITY_ROLE_CONTEXTS,
  auditMigrationLedger,
  auditPostHardeningMigrationSql,
  buildRpcRoleAccessMatrix,
  buildTableRoleAccessMatrix,
  discoverPublicTablesFromMigrations,
  evaluatePostgrestAnonResponse,
  probeLivePostgrestAnonAccess,
} from '../rls-zero-exfiltration.ts';

const REPO_ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(REPO_ROOT, 'supabase', 'migrations');

describe('SIAA-146 ([SEC-10]): Automated RLS Zero-Exfiltration Regression Suite', () => {
  describe('Section 1: Chronological Supabase Migration Ledger Audit', () => {
    it('discovers all public tables across all migrations and verifies 100% manifest coverage with zero violations', () => {
      const discovered = discoverPublicTablesFromMigrations(MIGRATIONS_DIR);
      assert.ok(discovered.length >= 16, `Expected at least 16 public tables, found ${discovered.length}`);

      const { violations } = auditMigrationLedger(MIGRATIONS_DIR);
      assert.deepEqual(
        violations,
        [],
        `RLS migration ledger regression detected:\n${violations
          .map((v) => `[${v.rule}] ${v.file}: ${v.detail} -> ${v.remediation}`)
          .join('\n')}`
      );
    });

    it('catches synthetic post-hardening regressions (GRANT TO anon, PUBLIC, USING(true), WITH CHECK(true), DISABLE RLS)', () => {
      const regressions = [
        {
          name: 'GRANT SELECT TO anon',
          sql: 'GRANT SELECT ON TABLE public.products TO anon;',
          expectedRule: 'ANON_GRANT',
        },
        {
          name: 'GRANT ALL TO PUBLIC',
          sql: 'GRANT ALL ON TABLE public.transactions TO PUBLIC;',
          expectedRule: 'PUBLIC_GRANT',
        },
        {
          name: 'Permissive USING (true)',
          sql: 'CREATE POLICY "bad_read" ON public.products FOR SELECT TO authenticated USING (true);',
          expectedRule: 'PERMISSIVE_POLICY',
        },
        {
          name: 'Permissive WITH CHECK (true)',
          sql: 'CREATE POLICY "bad_write" ON public.products FOR INSERT TO authenticated WITH CHECK (true);',
          expectedRule: 'PERMISSIVE_POLICY',
        },
        {
          name: 'Policy targeting anon',
          sql: 'CREATE POLICY "anon_leak" ON public.products FOR SELECT TO anon USING (false);',
          expectedRule: 'ANON_OR_PUBLIC_POLICY',
        },
        {
          name: 'DISABLE ROW LEVEL SECURITY',
          sql: 'ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;',
          expectedRule: 'RLS_DISABLED',
        },
      ] as const;

      for (const sample of regressions) {
        const found = auditPostHardeningMigrationSql('20261209000000_regression_probe.sql', sample.sql);
        assert.ok(
          found.some((v) => v.rule === sample.expectedRule),
          `Expected regression "${sample.name}" to trigger rule ${sample.expectedRule}`
        );
      }
    });

    it('ignores commented-out SQL documentation while catching executable SQL', () => {
      const commentedOnly = `
        -- Previously had GRANT SELECT ON public.products TO anon;
        /* Historical policy used USING (true) */
        ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
      `;
      const found = auditPostHardeningMigrationSql('20261209000001_comment_only.sql', commentedOnly);
      assert.deepEqual(found, []);
    });
  });

  describe('Section 2: 5-Context Role Access Matrix (anon, cashier, mechanic, inventory_clerk, admin)', () => {
    it('evaluates every public table across all 5 security contexts and guarantees zero anon access', () => {
      const matrix = buildTableRoleAccessMatrix();
      assert.equal(matrix.length, TABLE_RLS_MANIFEST.length * SECURITY_ROLE_CONTEXTS.length);

      // Every table must deny both SELECT and WRITE for anon
      const anonEntries = matrix.filter((row) => row.role === 'anon');
      assert.equal(anonEntries.length, TABLE_RLS_MANIFEST.length);
      for (const row of anonEntries) {
        assert.equal(row.canSelect, false, `anon must NOT SELECT public.${row.table}`);
        assert.equal(row.canWrite, false, `anon must NOT WRITE public.${row.table}`);
      }

      // Admin-only forensic audit tables must deny SELECT for cashier, mechanic, and inventory_clerk
      const adminOnlyTables = ['security_audit_logs', 'pricing_rules_audit_logs', 'service_rate_audit_logs'];
      for (const table of adminOnlyTables) {
        for (const nonAdmin of ['cashier', 'mechanic', 'inventory_clerk'] as const) {
          const cell = matrix.find((m) => m.table === table && m.role === nonAdmin);
          assert.ok(cell, `Missing matrix cell for ${table} / ${nonAdmin}`);
          assert.equal(cell.canSelect, false, `${nonAdmin} must NOT read ${table}`);
        }
        const adminCell = matrix.find((m) => m.table === table && m.role === 'admin');
        assert.equal(adminCell?.canSelect, true, `admin must be able to read ${table}`);
        assert.equal(adminCell?.appendOnly, true, `${table} must remain append-only`);
      }

      // Mechanic must NOT read financial transactions or pricing_rules directly
      for (const restricted of ['transactions', 'transaction_items', 'pricing_rules'] as const) {
        const mechanicCell = matrix.find((m) => m.table === restricted && m.role === 'mechanic');
        assert.equal(mechanicCell?.canSelect, false, `mechanic must NOT read ${restricted}`);
        assert.equal(mechanicCell?.canWrite, false, `mechanic must NOT write ${restricted}`);
      }

      // Inventory clerk must NOT write POS transactions or manage user profiles
      for (const restricted of ['transactions', 'transaction_items', 'profiles'] as const) {
        const clerkCell = matrix.find((m) => m.table === restricted && m.role === 'inventory_clerk');
        assert.equal(clerkCell?.canWrite, false, `inventory_clerk must NOT write ${restricted}`);
      }
    });

    it('evaluates every public RPC across all 5 security contexts and guarantees zero anon execution', () => {
      const rpcMatrix = buildRpcRoleAccessMatrix();
      assert.equal(rpcMatrix.length, RPC_SECURITY_MANIFEST.length * SECURITY_ROLE_CONTEXTS.length);

      const anonRpcs = rpcMatrix.filter((row) => row.role === 'anon');
      assert.equal(anonRpcs.length, RPC_SECURITY_MANIFEST.length);
      for (const row of anonRpcs) {
        assert.equal(row.canExecute, false, `anon must NOT execute RPC ${row.rpcName}`);
      }

      // verify_profile_pin_hash must be locked strictly to service_role (false for all client roles)
      const pinVerifyRows = rpcMatrix.filter((row) => row.rpcName === 'verify_profile_pin_hash');
      for (const row of pinVerifyRows) {
        assert.equal(
          row.canExecute,
          false,
          `verify_profile_pin_hash must be service_role-only (denied for ${row.role})`
        );
      }

      // Executive analytics RPCs must deny cashier, mechanic, and inventory_clerk
      for (const analyticsRpc of ['get_executive_kpis', 'get_revenue_trend_7d', 'get_category_pnl']) {
        for (const nonAdmin of ['cashier', 'mechanic', 'inventory_clerk'] as const) {
          const cell = rpcMatrix.find((r) => r.rpcName === analyticsRpc && r.role === nonAdmin);
          assert.equal(cell?.canExecute, false, `${nonAdmin} must NOT execute ${analyticsRpc}`);
        }
        const adminCell = rpcMatrix.find((r) => r.rpcName === analyticsRpc && r.role === 'admin');
        assert.equal(adminCell?.canExecute, true, `admin must be able to execute ${analyticsRpc}`);
      }
    });
  });

  describe('Section 3: Live PostgREST Zero-Exfiltration Probe Evaluator', () => {
    it('passes when PostgREST rejects anon with 401/403 or returns 0 rows, and fails on leaked rows', () => {
      assert.equal(evaluatePostgrestAnonResponse('products', 'table', 401, { message: 'JWT required' }).passed, true);
      assert.equal(evaluatePostgrestAnonResponse('products', 'table', 403, { message: 'permission denied' }).passed, true);
      assert.equal(evaluatePostgrestAnonResponse('products', 'table', 200, []).passed, true);

      const leaked = evaluatePostgrestAnonResponse('products', 'table', 200, [{ id: '1', sku: 'BRAKE-01' }]);
      assert.equal(leaked.passed, false);
      assert.equal(leaked.rowCount, 1);
      assert.match(leaked.remediation ?? '', /leaked 1 row/i);

      assert.equal(evaluatePostgrestAnonResponse('get_executive_kpis', 'rpc', 403, {}).passed, true);
      assert.equal(evaluatePostgrestAnonResponse('get_executive_kpis', 'rpc', 404, {}).passed, true);
      assert.equal(evaluatePostgrestAnonResponse('get_executive_kpis', 'rpc', 200, { revenue: 100 }).passed, false);
    });

    it('probes every public table and RPC via mocked fetch and fails immediately if any table leaks rows', async () => {
      const mockFetch = (async (input: string | URL) => {
        const url = String(input);
        if (url.includes('/rest/v1/rpc/')) {
          return new Response(JSON.stringify({ message: 'permission denied for function' }), {
            status: 403,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ message: 'permission denied for schema public' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        });
      }) as typeof fetch;

      const results = await probeLivePostgrestAnonAccess({
        supabaseUrl: 'https://example.supabase.co',
        anonKey: 'test-anon-key-placeholder',
        fetchImpl: mockFetch,
      });

      assert.equal(results.length, TABLE_RLS_MANIFEST.length + RPC_SECURITY_MANIFEST.length);
      assert.equal(results.every((r) => r.passed), true);
    });

    it('executes live PostgREST anon probe when SUPABASE_TEST_URL and SUPABASE_TEST_ANON_KEY are configured', async () => {
      const liveUrl = process.env.SUPABASE_TEST_URL?.trim();
      const liveAnonKey = process.env.SUPABASE_TEST_ANON_KEY?.trim();

      if (!liveUrl || !liveAnonKey) {
        // Offline / PR environment without live staging credentials: static ledger & matrix above remain authoritative
        return;
      }

      const results = await probeLivePostgrestAnonAccess({
        supabaseUrl: liveUrl,
        anonKey: liveAnonKey,
      });

      const failed = results.filter((r) => !r.passed);
      assert.deepEqual(
        failed,
        [],
        `Live PostgREST zero-exfiltration failure(s):\n${failed
          .map((f) => `${f.kind}:${f.target} (HTTP ${f.status}) -> ${f.remediation}`)
          .join('\n')}`
      );
    });
  });
});
