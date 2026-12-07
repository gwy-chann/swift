import 'server-only';
import type {
  AllowedProductionSslMode,
  DatabaseConnectionValidationResult,
  DatabaseHardeningManifest,
} from '@/specs/138-least-privilege-pg-roles-tls-dump-prevention/contracts/database-security-contracts';

export const BANNED_PRODUCTION_DB_USERS: readonly string[] = [
  'postgres',
  'supabase_admin',
  'supabase_auth_admin',
  'supabase_storage_admin',
  'rdsadmin',
  'root',
] as const;

export const ALLOWED_PRODUCTION_SSL_MODES: readonly AllowedProductionSslMode[] = [
  'require',
  'verify-ca',
  'verify-full',
] as const;

const BANNED_USER_SET = new Set(BANNED_PRODUCTION_DB_USERS.map((u) => u.toLowerCase()));
const ALLOWED_SSL_SET = new Set<string>(ALLOWED_PRODUCTION_SSL_MODES);

export class DatabaseConfigurationError extends Error {
  public readonly violations: readonly string[];

  constructor(violations: readonly string[]) {
    super(
      [
        'SWIFT Fail-Fast Database Security Validation failed:',
        ...violations.map((v) => `  - ${v}`),
      ].join('\n')
    );
    this.name = 'DatabaseConfigurationError';
    this.violations = Object.freeze([...violations]);
  }
}

export const DATABASE_HARDENING_MANIFEST: DatabaseHardeningManifest = {
  migrationFile: 'supabase/migrations/20261208010000_least_privilege_app_roles.sql',
  appRole: {
    roleName: 'swift_app',
    canLogin: true,
    superuser: false,
    createDb: false,
    createRole: false,
    inherit: false,
    replication: false,
    bypassRls: false,
    statementTimeout: '15s',
    idleInTransactionTimeout: '30s',
    lockTimeout: '5s',
  },
  migratorRole: {
    roleName: 'swift_migrator',
    canLogin: true,
    superuser: false,
    createDb: false,
    createRole: false,
    inherit: false,
    replication: false,
    bypassRls: false,
  },
  backupRole: {
    roleName: 'swift_backup',
    canLogin: false,
    superuser: false,
    createDb: false,
    createRole: false,
    inherit: false,
    replication: false,
    bypassRls: false,
  },
  bannedProductionUsers: BANNED_PRODUCTION_DB_USERS,
  allowedProductionSslModes: ALLOWED_PRODUCTION_SSL_MODES,
  revokedPredefinedRoles: [
    'pg_read_server_files',
    'pg_write_server_files',
    'pg_execute_server_program',
    'pg_read_all_data',
    'pg_write_all_data',
    'pg_monitor',
    'pg_read_all_settings',
    'pg_read_all_stats',
  ],
  tableGrants: [
    { table: 'profiles', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'products', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'motorcycle_models', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'product_fitments', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'labor_services', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'pricing_rules', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'staff_shifts', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'service_bays', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'work_orders', tier: 'mutable', privileges: ['SELECT', 'INSERT', 'UPDATE'] },
    { table: 'transactions', tier: 'append_only', privileges: ['SELECT', 'INSERT'] },
    { table: 'transaction_items', tier: 'append_only', privileges: ['SELECT', 'INSERT'] },
    { table: 'security_audit_logs', tier: 'append_only', privileges: ['SELECT', 'INSERT'] },
    { table: 'stock_adjustment_logs', tier: 'append_only', privileges: ['SELECT', 'INSERT'] },
    { table: 'pricing_rules_audit_logs', tier: 'append_only', privileges: ['SELECT', 'INSERT'] },
    { table: 'service_rate_audit_logs', tier: 'append_only', privileges: ['SELECT', 'INSERT'] },
    { table: 'staff_shift_audit_logs', tier: 'append_only', privileges: ['SELECT', 'INSERT'] },
  ],
  approvedAppRpcs: [
    'public.is_admin()',
    'public.adjust_product_stock(TEXT, TEXT, INTEGER, TEXT, TEXT)',
    'public.process_pos_checkout(JSONB, JSONB)',
    'public.get_moto_matcher_matrix(UUID, TEXT, TEXT)',
    'public.get_executive_kpis(DATE)',
    'public.get_revenue_trend_7d(DATE)',
    'public.get_category_pnl(TIMESTAMPTZ, TIMESTAMPTZ)',
    'public.log_security_event(TEXT, TEXT, TEXT, JSONB)',
    'public.clock_in_shift(TEXT, TEXT, UUID)',
    'public.clock_out_shift(UUID, TEXT, UUID)',
    'public.toggle_shift_break(UUID, UUID)',
  ],
  deniedAppRpcs: ['public.verify_profile_pin_hash(UUID, TEXT)'],
  prodComposeFile: 'docker-compose.prod.yml',
  postgresProdConfFile: 'infra/postgres/postgresql.prod.conf',
  pgHbaProdConfFile: 'infra/postgres/pg_hba.prod.conf',
  backupRunbookFile: 'docs/security/database-backup-and-hardening-runbook.md',
};

export interface DatabaseValidationOptions {
  requireTls?: boolean;
  forbidSuperuser?: boolean;
  explicitUser?: string;
}

/**
 * Validates a PostgreSQL or JDBC PostgreSQL connection URL against SIAA-138 invariants.
 * Security Invariant: NEVER echoes passwords or raw connection strings in violations.
 */
export function validateDatabaseConnectionUrl(
  connectionUrl: string | undefined | null,
  options: DatabaseValidationOptions = {}
): DatabaseConnectionValidationResult {
  const { requireTls = true, forbidSuperuser = true, explicitUser } = options;
  const violations: string[] = [];

  if (!connectionUrl || !connectionUrl.trim()) {
    return {
      valid: false,
      violations: ['DATABASE_URL: missing or blank'],
    };
  }

  const normalized = connectionUrl.trim().replace(/^jdbc:/i, '');
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return {
      valid: false,
      violations: ['DATABASE_URL: invalid PostgreSQL connection URL syntax'],
    };
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    violations.push('DATABASE_URL: unsupported protocol (must be postgresql:// or postgres://)');
  }

  const resolvedUser =
    explicitUser?.trim() ||
    decodeURIComponent(parsed.username || '').trim() ||
    parsed.searchParams.get('user')?.trim() ||
    undefined;

  const resolvedSslMode = parsed.searchParams.get('sslmode')?.trim().toLowerCase() || undefined;

  if (forbidSuperuser && resolvedUser && BANNED_USER_SET.has(resolvedUser.toLowerCase())) {
    violations.push(
      "DATABASE_URL: superuser/admin database role is forbidden in production (use dedicated least-privilege role 'swift_app')"
    );
  }

  if (requireTls) {
    if (!resolvedSslMode) {
      violations.push(
        'DATABASE_URL: mandatory TLS required in production (set sslmode=require, verify-ca, or verify-full)'
      );
    } else if (!ALLOWED_SSL_SET.has(resolvedSslMode)) {
      violations.push(
        `DATABASE_URL: insecure sslmode '${resolvedSslMode}' rejected in production (must be require, verify-ca, or verify-full)`
      );
    }
  }

  return {
    valid: violations.length === 0,
    violations,
    resolvedUser,
    resolvedSslMode,
  };
}

/**
 * Fail-fast production guard for DATABASE_URL.
 * Throws DatabaseConfigurationError if non-TLS or superuser credentials are detected.
 */
export function assertProductionDatabaseConfig(
  env: Record<string, string | undefined> = process.env
): string {
  const url = env.DATABASE_URL;
  const result = validateDatabaseConnectionUrl(url, {
    requireTls: true,
    forbidSuperuser: true,
    explicitUser: env.DATABASE_USER,
  });

  if (!result.valid) {
    throw new DatabaseConfigurationError(result.violations);
  }

  return url!.trim();
}
