import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  HARDENING_MIGRATION_FILE,
  POSTGREST_HARDENING_CONFIG,
  RPC_SECURITY_MANIFEST,
  TABLE_RLS_MANIFEST,
} from '../rls-policy-manifest.ts';

const REPO_ROOT = process.cwd();
const MIGRATION_PATH = path.join(REPO_ROOT, HARDENING_MIGRATION_FILE);
const CONFIG_TOML_PATH = path.join(REPO_ROOT, 'supabase', 'config.toml');

const migrationSql = readFileSync(MIGRATION_PATH, 'utf8');
const executableSql = migrationSql
  .split(/\r?\n/)
  .filter((line) => !line.trimStart().startsWith('--'))
  .join('\n');
const configToml = readFileSync(CONFIG_TOML_PATH, 'utf8');

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

describe('SIAA-137 ([SEC-01]): Revoke Anonymous Access & Enforce Role-Scoped RLS', () => {
  describe('Section 1: Anonymous & PUBLIC Privilege Revocation', () => {
    it('revokes all table, sequence, function, and schema privileges from PUBLIC and anon', () => {
      assert.match(
        migrationSql,
        /REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC,\s*anon;/i
      );
      assert.match(
        migrationSql,
        /REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC,\s*anon;/i
      );
      assert.match(
        migrationSql,
        /REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC,\s*anon;/i
      );
      assert.match(migrationSql, /REVOKE USAGE ON SCHEMA public FROM anon;/i);
    });

    it('locks down default privileges for future objects in schema public', () => {
      assert.match(
        migrationSql,
        /ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC,\s*anon;/i
      );
      assert.match(
        migrationSql,
        /ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC,\s*anon;/i
      );
      assert.match(
        migrationSql,
        /ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC,\s*anon;/i
      );
    });

    it('never grants any table or function privilege to anon in the hardening migration', () => {
      assert.doesNotMatch(migrationSql, /\bGRANT\b[^;]*\bTO\b[^;]*\banon\b/i);
    });
  });

  describe('Section 2: Private Schema RBAC Helpers', () => {
    it('defines non-exposed private schema RBAC helpers with SECURITY DEFINER and empty search_path', () => {
      assert.match(migrationSql, /CREATE SCHEMA IF NOT EXISTS private;/i);
      assert.match(migrationSql, /REVOKE ALL ON SCHEMA private FROM PUBLIC,\s*anon;/i);
      assert.match(migrationSql, /CREATE OR REPLACE FUNCTION private\.is_service_role\(\)/i);
      assert.match(migrationSql, /CREATE OR REPLACE FUNCTION private\.current_user_role\(\)/i);
      assert.match(
        migrationSql,
        /CREATE OR REPLACE FUNCTION private\.has_any_role\(allowed_roles public\.user_role\[\]\)/i
      );
      assert.match(
        migrationSql,
        /CREATE OR REPLACE FUNCTION private\.has_permission\(perm_key TEXT\)/i
      );
    });

    it('never trusts user_metadata for authorization decisions', () => {
      assert.doesNotMatch(migrationSql, /auth\.jwt\(\)\s*->>?\s*'user_metadata'/i);
    });
  });

  describe('Section 3: Strict Role-Scoped RLS Policies Across All 16 Public Tables', () => {
    it('covers all 16 public tables with RLS enabled, legacy policies dropped, and role-scoped policies created', () => {
      assert.equal(TABLE_RLS_MANIFEST.length, 16);

      for (const entry of TABLE_RLS_MANIFEST) {
        assert.equal(entry.anonAllowed, false, `${entry.table} must never allow anon`);

        // Table must enable RLS
        assert.match(
          migrationSql,
          new RegExp(`ALTER TABLE public\\.${entry.table} ENABLE ROW LEVEL SECURITY;`, 'i'),
          `Missing ENABLE ROW LEVEL SECURITY on public.${entry.table}`
        );

        // Every legacy permissive policy must be explicitly dropped
        for (const legacyPolicy of entry.legacyPoliciesDropped) {
          assert.match(
            migrationSql,
            new RegExp(
              `DROP POLICY IF EXISTS "${escapeRegExp(legacyPolicy)}" ON public\\.${entry.table};`,
              'i'
            ),
            `Missing DROP POLICY for legacy policy "${legacyPolicy}" on public.${entry.table}`
          );
        }

        // Every required hardened policy must be created TO authenticated
        for (const requiredPolicy of entry.requiredPolicies) {
          assert.match(
            migrationSql,
            new RegExp(
              `CREATE POLICY "${escapeRegExp(requiredPolicy)}"\\s+ON public\\.${entry.table}\\s+FOR\\s+(?:SELECT|INSERT|UPDATE|DELETE|ALL)\\s+TO authenticated`,
              'i'
            ),
            `Missing TO authenticated CREATE POLICY "${requiredPolicy}" on public.${entry.table}`
          );
        }

        // Append-only tables must revoke UPDATE/DELETE/TRUNCATE from authenticated/anon/PUBLIC
        if (entry.appendOnlyForAuthenticated) {
          assert.match(
            migrationSql,
            new RegExp(
              `REVOKE UPDATE,\\s*DELETE,\\s*TRUNCATE ON TABLE public\\.${entry.table} FROM authenticated,\\s*anon,\\s*PUBLIC;`,
              'i'
            ),
            `Missing append-only REVOKE on public.${entry.table}`
          );
        }
      }
    });

    it('contains ZERO permissive USING (true) or WITH CHECK (true) or TO anon policies', () => {
      assert.doesNotMatch(executableSql, /USING\s*\(\s*true\s*\)/i);
      assert.doesNotMatch(executableSql, /WITH CHECK\s*\(\s*true\s*\)/i);
      assert.doesNotMatch(executableSql, /CREATE POLICY[\s\S]{0,200}\bTO\s+(?:anon|PUBLIC)\b/i);
    });

    it('restricts admin-only audit tables strictly to admin role for SELECT', () => {
      const adminOnlyReadTables = [
        'security_audit_logs',
        'pricing_rules_audit_logs',
        'service_rate_audit_logs',
      ] as const;

      for (const table of adminOnlyReadTables) {
        const entry = TABLE_RLS_MANIFEST.find((t) => t.table === table);
        assert.ok(entry, `Manifest missing ${table}`);
        assert.deepEqual(entry.selectRoles, ['admin']);
      }
    });
  });

  describe('Section 4: Hardened SECURITY DEFINER RPCs', () => {
    it('drops obsolete unguarded shift-punch overloads', () => {
      assert.match(migrationSql, /DROP FUNCTION IF EXISTS public\.clock_in_shift\(TEXT,\s*TEXT\);/i);
      assert.match(migrationSql, /DROP FUNCTION IF EXISTS public\.clock_out_shift\(UUID,\s*TEXT\);/i);
      assert.match(migrationSql, /DROP FUNCTION IF EXISTS public\.toggle_shift_break\(UUID\);/i);
    });

    it('revokes EXECUTE from PUBLIC and anon on every hardened RPC and locks PIN verification to service_role', () => {
      assert.equal(RPC_SECURITY_MANIFEST.length, 12);

      for (const rpc of RPC_SECURITY_MANIFEST) {
        assert.equal(rpc.anonExecuteAllowed, false);
        assert.equal(rpc.publicExecuteAllowed, false);

        const escapedSig = escapeRegExp(rpc.signature);
        assert.match(
          migrationSql,
          new RegExp(`REVOKE ALL ON FUNCTION ${escapedSig} FROM PUBLIC,\\s*anon`, 'i'),
          `Missing REVOKE ALL FROM PUBLIC, anon on ${rpc.signature}`
        );

        if (rpc.authenticatedExecuteAllowed) {
          assert.match(
            migrationSql,
            new RegExp(`GRANT EXECUTE ON FUNCTION ${escapedSig} TO authenticated,\\s*service_role;`, 'i'),
            `Missing GRANT EXECUTE TO authenticated, service_role on ${rpc.signature}`
          );
        } else {
          assert.match(
            migrationSql,
            new RegExp(`REVOKE ALL ON FUNCTION ${escapedSig} FROM PUBLIC,\\s*anon,\\s*authenticated;`, 'i'),
            `Missing authenticated REVOKE on service_role-only RPC ${rpc.signature}`
          );
          assert.match(
            migrationSql,
            new RegExp(`GRANT EXECUTE ON FUNCTION ${escapedSig} TO service_role;`, 'i'),
            `Missing service_role GRANT on ${rpc.signature}`
          );
        }
      }
    });

    it('enforces UNAUTHENTICATED and UNAUTHORIZED guards inside mutating and analytics RPCs', () => {
      const guardedRpcs = [
        'adjust_product_stock',
        'process_pos_checkout',
        'get_moto_matcher_matrix',
        'get_executive_kpis',
        'get_revenue_trend_7d',
        'get_category_pnl',
        'log_security_event',
        'clock_in_shift',
        'clock_out_shift',
        'toggle_shift_break',
      ];

      for (const fnName of guardedRpcs) {
        const fnStart = migrationSql.indexOf(`CREATE OR REPLACE FUNCTION public.${fnName}(`);
        assert.ok(fnStart !== -1, `Function public.${fnName} not found in migration`);
        const fnEnd = migrationSql.indexOf('$$;', fnStart);
        assert.ok(fnEnd !== -1, `End delimiter for public.${fnName} not found`);
        const body = migrationSql.slice(fnStart, fnEnd);

        assert.match(body, /private\.is_service_role\(\)/i, `${fnName} missing service_role check`);
        assert.match(body, /auth\.uid\(\)/i, `${fnName} missing auth.uid() check`);
        assert.match(body, /ERRCODE\s*=\s*'42501'/i, `${fnName} missing 42501 UNAUTHORIZED guard`);
      }
    });
  });

  describe('Section 5: PostgREST Configuration & OpenAPI Introspection', () => {
    it('caps [api].max_rows between 100 and 500 in supabase/config.toml', () => {
      const match = configToml.match(/^max_rows\s*=\s*(\d+)/m);
      assert.ok(match, 'max_rows not found in supabase/config.toml');
      const maxRows = Number(match[1]);

      assert.equal(maxRows, POSTGREST_HARDENING_CONFIG.configuredMaxRows);
      assert.ok(
        maxRows >= POSTGREST_HARDENING_CONFIG.minAllowedMaxRows &&
          maxRows <= POSTGREST_HARDENING_CONFIG.maxAllowedMaxRows,
        `max_rows (${maxRows}) must be between 100 and 500`
      );
    });

    it('restricts exposed PostgREST schemas to public only (excluding private & graphql_public)', () => {
      const match = configToml.match(/^schemas\s*=\s*\[([^\]]+)\]/m);
      assert.ok(match, 'schemas not found in supabase/config.toml');
      assert.equal(match[1].trim(), '"public"');
    });

    it('disables PostgREST OpenAPI introspection in the migration', () => {
      assert.match(
        migrationSql,
        /ALTER ROLE authenticator SET pgrst\.openapi_mode\s*=\s*'disabled';/i
      );
    });
  });
});
