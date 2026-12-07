/**
 * Canonical Security Contracts for SIAA-138 ([SEC-02]):
 * Least-Privilege PostgreSQL App Roles, Mandatory TLS & Database Dump Prevention
 */

export type AllowedProductionSslMode = 'require' | 'verify-ca' | 'verify-full';

export type DisallowedProductionSslMode = 'disable' | 'allow' | 'prefer';

export type TablePrivilege = 'SELECT' | 'INSERT' | 'UPDATE';

export interface PostgresRoleContract {
  readonly roleName: 'swift_app' | 'swift_migrator' | 'swift_backup';
  readonly canLogin: boolean;
  readonly superuser: false;
  readonly createDb: false;
  readonly createRole: false;
  readonly inherit: false;
  readonly replication: false;
  readonly bypassRls: false;
  readonly statementTimeout?: string;
  readonly idleInTransactionTimeout?: string;
  readonly lockTimeout?: string;
}

export interface TablePrivilegeGrantContract {
  readonly table: string;
  readonly tier: 'mutable' | 'append_only';
  readonly privileges: readonly TablePrivilege[];
}

export interface DatabaseConnectionValidationResult {
  readonly valid: boolean;
  readonly violations: readonly string[];
  readonly resolvedUser?: string;
  readonly resolvedSslMode?: string;
}

export interface DatabaseHardeningManifest {
  readonly migrationFile: string;
  readonly appRole: PostgresRoleContract;
  readonly migratorRole: PostgresRoleContract;
  readonly backupRole: PostgresRoleContract;
  readonly bannedProductionUsers: readonly string[];
  readonly allowedProductionSslModes: readonly AllowedProductionSslMode[];
  readonly revokedPredefinedRoles: readonly string[];
  readonly tableGrants: readonly TablePrivilegeGrantContract[];
  readonly approvedAppRpcs: readonly string[];
  readonly deniedAppRpcs: readonly string[];
  readonly prodComposeFile: string;
  readonly postgresProdConfFile: string;
  readonly pgHbaProdConfFile: string;
  readonly backupRunbookFile: string;
}
