/**
 * Automated RLS Zero-Exfiltration Regression Engine (SIAA-146 / [SEC-10])
 *
 * Provides deterministic offline verification across the entire chronological
 * `supabase/migrations/*.sql` ledger AND optional live PostgREST anon/role probing
 * so future migrations can never silently re-expose tables or RPCs to `anon`
 * or weaken role-scoped RLS policies.
 */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import {
  RPC_SECURITY_MANIFEST,
  TABLE_RLS_MANIFEST,
} from './rls-policy-manifest.ts';
import type {
  LivePostgrestProbeResult,
  MigrationAuditViolation,
  RpcRoleAccessExpectation,
  SecurityRoleContext,
  TableRoleAccessExpectation,
} from '@/specs/146-security-regression-suite-ci/contracts/security-regression.contract';

export const SECURITY_ROLE_CONTEXTS: readonly SecurityRoleContext[] = [
  'anon',
  'cashier',
  'mechanic',
  'inventory_clerk',
  'admin',
] as const;

/**
 * Timestamp prefix of the SIAA-137 baseline hardening migration.
 * Every migration at or after this prefix MUST remain 100% free of anon grants,
 * PUBLIC grants, permissive USING(true)/WITH CHECK(true) policies, or DISABLE RLS.
 */
export const HARDENING_BASELINE_PREFIX = '20261208000000';

/**
 * Removes SQL single-line (`-- ...`) and block (`/* ... *\/`) comments
 * so static security assertions only inspect executable SQL statements.
 */
export function stripSqlComments(sql: string): string {
  const withoutBlockComments = sql.replace(/\/\*[\s\S]*?\*\//g, '');
  return withoutBlockComments
    .split(/\r?\n/)
    .map((line) => {
      const commentIdx = line.indexOf('--');
      return commentIdx >= 0 ? line.slice(0, commentIdx) : line;
    })
    .join('\n');
}

/**
 * Discovers every table created in the `public` schema across all chronological
 * SQL migrations in `migrationsDir`.
 */
export function discoverPublicTablesFromMigrations(migrationsDir: string): string[] {
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const tables = new Set<string>();
  const createTableRegex = /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w."]+)/gi;

  for (const file of files) {
    const rawSql = readFileSync(path.join(migrationsDir, file), 'utf8');
    const executable = stripSqlComments(rawSql);
    for (const match of executable.matchAll(createTableRegex)) {
      const rawIdentifier = match[1].replaceAll('"', '');
      if (rawIdentifier.includes('.')) {
        const [schema, table] = rawIdentifier.split('.');
        if (schema.toLowerCase() === 'public' && table) {
          tables.add(table.toLowerCase());
        }
      } else if (rawIdentifier) {
        tables.add(rawIdentifier.toLowerCase());
      }
    }
  }

  return Array.from(tables).sort();
}

/**
 * Audits a single post-hardening SQL migration for zero-exfiltration regressions.
 */
export function auditPostHardeningMigrationSql(
  fileName: string,
  rawSql: string
): MigrationAuditViolation[] {
  const violations: MigrationAuditViolation[] = [];
  const executable = stripSqlComments(rawSql);

  const checks: Array<{
    rule: MigrationAuditViolation['rule'];
    pattern: RegExp;
    detail: string;
    remediation: string;
  }> = [
    {
      rule: 'ANON_GRANT',
      pattern: /\bGRANT\b[^;]*\bTO\b[^;]*\banon\b/i,
      detail: `Migration ${fileName} grants privilege(s) to PostgreSQL role "anon".`,
      remediation:
        'Remove all GRANT ... TO anon statements. Anonymous PostgREST access is permanently prohibited under SIAA-137/SIAA-146.',
    },
    {
      rule: 'PUBLIC_GRANT',
      pattern: /\bGRANT\b[^;]*\bTO\b[^;]*\bPUBLIC\b/i,
      detail: `Migration ${fileName} grants privilege(s) to PUBLIC.`,
      remediation:
        'Replace GRANT ... TO PUBLIC with least-privilege GRANT ... TO authenticated or service_role.',
    },
    {
      rule: 'PERMISSIVE_POLICY',
      pattern: /\b(?:USING|WITH\s+CHECK)\s*\(\s*true\s*\)/i,
      detail: `Migration ${fileName} declares a permissive USING (true) or WITH CHECK (true) RLS policy.`,
      remediation:
        'Replace USING (true) / WITH CHECK (true) with role-scoped predicates using private.has_any_role(...) or auth.uid() ownership checks.',
    },
    {
      rule: 'ANON_OR_PUBLIC_POLICY',
      pattern: /\bCREATE\s+POLICY\b[\s\S]{0,240}\bTO\s+(?:anon|PUBLIC)\b/i,
      detail: `Migration ${fileName} creates an RLS policy targeting "anon" or "PUBLIC".`,
      remediation:
        'Scope every CREATE POLICY strictly to "TO authenticated" (or service_role where explicitly required).',
    },
    {
      rule: 'RLS_DISABLED',
      pattern: /\bALTER\s+TABLE\b[^;]*\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i,
      detail: `Migration ${fileName} disables Row-Level Security on a table.`,
      remediation:
        'Never disable RLS in migrations. Keep ENABLE ROW LEVEL SECURITY active on every public table.',
    },
  ];

  for (const check of checks) {
    if (check.pattern.test(executable)) {
      violations.push({
        file: `supabase/migrations/${fileName}`,
        rule: check.rule,
        detail: check.detail,
        remediation: check.remediation,
      });
    }
  }

  return violations;
}

/**
 * Audits the complete `supabase/migrations` ledger:
 * 1. Every `public` table created anywhere in migrations must exist in `TABLE_RLS_MANIFEST`.
 * 2. Every discovered `public` table must have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.
 * 3. Every migration at or after `HARDENING_BASELINE_PREFIX` must pass `auditPostHardeningMigrationSql`.
 */
export function auditMigrationLedger(migrationsDir: string): {
  discoveredTables: string[];
  violations: MigrationAuditViolation[];
} {
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const discoveredTables = discoverPublicTablesFromMigrations(migrationsDir);
  const manifestTableSet = new Set<string>(TABLE_RLS_MANIFEST.map((t) => t.table));
  const violations: MigrationAuditViolation[] = [];

  let combinedExecutableSql = '';
  for (const file of files) {
    const rawSql = readFileSync(path.join(migrationsDir, file), 'utf8');
    const executable = stripSqlComments(rawSql);
    combinedExecutableSql += `\n${executable}`;

    const timestampPrefix = file.slice(0, HARDENING_BASELINE_PREFIX.length);
    if (/^\d{14}$/.test(timestampPrefix) && timestampPrefix >= HARDENING_BASELINE_PREFIX) {
      violations.push(...auditPostHardeningMigrationSql(file, rawSql));
    }
  }

  for (const table of discoveredTables) {
    if (!manifestTableSet.has(table)) {
      violations.push({
        file: 'lib/security/rls-policy-manifest.ts',
        rule: 'UNMANIFESTED_TABLE',
        detail: `Public table "public.${table}" exists in migrations but is missing from TABLE_RLS_MANIFEST.`,
        remediation: `Register "public.${table}" in TABLE_RLS_MANIFEST with anonAllowed: false and strict role-scoped RLS policies.`,
      });
    }

    const rlsRegex = new RegExp(
      `\\bALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?(?:public\\.)?"?${table}"?\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY\\b`,
      'i'
    );
    if (!rlsRegex.test(combinedExecutableSql)) {
      violations.push({
        file: 'supabase/migrations/',
        rule: 'MISSING_RLS_ENABLE',
        detail: `Public table "public.${table}" never executes ENABLE ROW LEVEL SECURITY.`,
        remediation: `Add "ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;" and role-scoped TO authenticated policies in a migration.`,
      });
    }
  }

  return { discoveredTables, violations };
}

/**
 * Generates the exhaustive 5-context (anon, cashier, mechanic, inventory_clerk, admin)
 * table access matrix from `TABLE_RLS_MANIFEST`.
 */
export function buildTableRoleAccessMatrix(): TableRoleAccessExpectation[] {
  const matrix: TableRoleAccessExpectation[] = [];

  for (const entry of TABLE_RLS_MANIFEST) {
    for (const role of SECURITY_ROLE_CONTEXTS) {
      if (role === 'anon') {
        matrix.push({
          table: entry.table,
          role,
          canSelect: false,
          canWrite: false,
          ownershipScoped: false,
          appendOnly: entry.appendOnlyForAuthenticated,
        });
        continue;
      }

      matrix.push({
        table: entry.table,
        role,
        canSelect: entry.selectRoles.includes(role),
        canWrite: entry.writeRoles.includes(role),
        ownershipScoped: Boolean(entry.ownershipScopedSelect) && role !== 'admin',
        appendOnly: entry.appendOnlyForAuthenticated,
      });
    }
  }

  return matrix;
}

/**
 * Generates the exhaustive 5-context RPC execution matrix from `RPC_SECURITY_MANIFEST`.
 */
export function buildRpcRoleAccessMatrix(): RpcRoleAccessExpectation[] {
  const matrix: RpcRoleAccessExpectation[] = [];

  for (const rpc of RPC_SECURITY_MANIFEST) {
    for (const role of SECURITY_ROLE_CONTEXTS) {
      if (role === 'anon') {
        matrix.push({
          rpcName: rpc.name,
          signature: rpc.signature,
          role,
          canExecute: false,
        });
        continue;
      }

      if (!rpc.authenticatedExecuteAllowed) {
        matrix.push({
          rpcName: rpc.name,
          signature: rpc.signature,
          role,
          canExecute: false,
        });
        continue;
      }

      const canExecute = rpc.allowedRoles ? rpc.allowedRoles.includes(role) : true;
      matrix.push({
        rpcName: rpc.name,
        signature: rpc.signature,
        role,
        canExecute,
      });
    }
  }

  return matrix;
}

/**
 * Evaluates a single PostgREST HTTP response to an anonymous (`anon` key) query.
 * - Tables pass iff status is 401/403 OR (status is 200 and returned array has 0 rows).
 * - RPCs pass iff status is 401/403/404 (404 occurs when PostgREST hides ungranted RPCs).
 */
export function evaluatePostgrestAnonResponse(
  target: string,
  kind: 'table' | 'rpc',
  status: number,
  parsedBody: unknown
): LivePostgrestProbeResult {
  if (status === 401 || status === 403) {
    return { target, kind, status, rowCount: 0, passed: true };
  }

  if (kind === 'rpc' && status === 404) {
    return { target, kind, status, rowCount: 0, passed: true };
  }

  if (kind === 'table' && status === 200 && Array.isArray(parsedBody)) {
    const rowCount = parsedBody.length;
    if (rowCount === 0) {
      return { target, kind, status, rowCount: 0, passed: true };
    }
    return {
      target,
      kind,
      status,
      rowCount,
      passed: false,
      remediation: `Table "public.${target}" leaked ${rowCount} row(s) to the anon key! Revoke anon privileges and enforce TO authenticated RLS.`,
    };
  }

  return {
    target,
    kind,
    status,
    rowCount: Array.isArray(parsedBody) ? parsedBody.length : null,
    passed: false,
    remediation: `${kind.toUpperCase()} "public.${target}" returned unexpected HTTP ${status} to anon key. Expected 401/403${kind === 'table' ? ' or 0 rows' : ''}.`,
  };
}

/**
 * Executes live PostgREST zero-exfiltration probes against every table and RPC
 * in the manifests using the anonymous key.
 */
export async function probeLivePostgrestAnonAccess(options: {
  supabaseUrl: string;
  anonKey: string;
  fetchImpl?: typeof fetch;
}): Promise<LivePostgrestProbeResult[]> {
  const fetchFn = options.fetchImpl ?? fetch;
  let baseUrl = options.supabaseUrl;
  while (baseUrl.endsWith('/')) {
    baseUrl = baseUrl.slice(0, -1);
  }
  const headers = {
    apikey: options.anonKey,
    Authorization: `Bearer ${options.anonKey}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  const results: LivePostgrestProbeResult[] = [];

  for (const entry of TABLE_RLS_MANIFEST) {
    const response = await fetchFn(
      `${baseUrl}/rest/v1/${encodeURIComponent(entry.table)}?select=*&limit=1`,
      { method: 'GET', headers }
    );
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    results.push(evaluatePostgrestAnonResponse(entry.table, 'table', response.status, body));
  }

  for (const rpc of RPC_SECURITY_MANIFEST) {
    const response = await fetchFn(
      `${baseUrl}/rest/v1/rpc/${encodeURIComponent(rpc.name)}`,
      { method: 'POST', headers, body: '{}' }
    );
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    results.push(evaluatePostgrestAnonResponse(rpc.name, 'rpc', response.status, body));
  }

  return results;
}
