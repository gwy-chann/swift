/**
 * SpecKit Contracts for SIAA-146 ([SEC-10]):
 * Automated Security Regression Suite, Dependency Audits & CI Secret Scanning
 */

export const SECURITY_ROLE_CONTEXTS = [
  'anon',
  'cashier',
  'mechanic',
  'inventory_clerk',
  'admin',
] as const;

export type SecurityRoleContext = (typeof SECURITY_ROLE_CONTEXTS)[number];

export type MigrationAuditRule =
  | 'UNMANIFESTED_TABLE'
  | 'MISSING_RLS_ENABLE'
  | 'ANON_GRANT'
  | 'PUBLIC_GRANT'
  | 'PERMISSIVE_POLICY'
  | 'ANON_OR_PUBLIC_POLICY'
  | 'RLS_DISABLED';

export interface MigrationAuditViolation {
  file: string;
  rule: MigrationAuditRule;
  detail: string;
  remediation: string;
}

export interface TableRoleAccessExpectation {
  table: string;
  role: SecurityRoleContext;
  canSelect: boolean;
  canWrite: boolean;
  ownershipScoped: boolean;
  appendOnly: boolean;
}

export interface RpcRoleAccessExpectation {
  rpcName: string;
  signature: string;
  role: SecurityRoleContext;
  canExecute: boolean;
}

export interface LivePostgrestProbeResult {
  target: string;
  kind: 'table' | 'rpc';
  status: number;
  rowCount: number | null;
  passed: boolean;
  remediation?: string;
}

export interface HeaderViolation {
  header: string;
  expected: string;
  actual: string | null;
  remediation: string;
}

export interface HeaderAssertionReport {
  source: 'nextjs-policy' | 'nginx-gateway' | 'live-http';
  passed: boolean;
  checkedHeaders: readonly string[];
  violations: readonly HeaderViolation[];
}

export interface ApiRouteGuardCheckResult {
  routeFile: string;
  isPublicAllowlisted: boolean;
  hasAuthGuard: boolean;
  passed: boolean;
  remediation?: string;
}
