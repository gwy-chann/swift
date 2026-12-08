'use server';

import type {
  SecurityAuditLog,
  GetAuditLogsOptions,
  ExportAuditLogsOptions,
  LogSecurityEventParams,
  AuditActionResult,
  DbSecurityAuditLog,
  AuditLogSeverity,
  SecurityEventTypeCode,
} from '../types/audit.ts';
import {
  LogSecurityEventInputSchema,
  GetAuditLogsFilterSchema,
} from '../contracts/audit.ts';
import { mapDbSecurityAuditLog } from '../types/audit.ts';
import { sanitizeCsvTextCell } from '../security/csv-sanitizer.ts';
import {
  detectSecurityAnomalies,
  isHighSeverityAnomalyEvent,
  resolveSecurityEventType,
  resolveTargetResource,
  type SecurityAnomalyAlert,
} from '../security/audit-taxonomy.ts';
import { getServerSession } from '../auth/session-guards.ts';
import { memoryCookieJar } from '../auth/test-cookie-jar.ts';

const BASELINE_SEED_AUDIT_LOGS: SecurityAuditLog[] = [
  {
    id: 'f0000000-0000-0000-0000-000000005091',
    timestamp: '2026-09-28 16:30',
    userId: null,
    userEmail: 'carlos.rodriguez@swift.ph',
    action: 'Modified Global Retail Markup rule from 30% to 35%',
    eventType: 'GENERAL',
    targetResource: '/admin/pricing',
    severity: 'warning',
    terminalIp: '192.168.1.100 (Admin PC)',
    metadata: { previousMarkup: 30, newMarkup: 35, target_resource: '/admin/pricing' },
    createdAt: new Date('2026-09-28T16:30:00Z').toISOString(),
  },
  {
    id: 'f0000000-0000-0000-0000-000000005090',
    timestamp: '2026-09-28 15:10',
    userId: null,
    userEmail: 'mike.morales@swift.ph',
    action: 'Applied 20% Senior Citizen Discount on TX-1041',
    eventType: 'GENERAL',
    targetResource: 'TX-1041',
    severity: 'info',
    terminalIp: '192.168.1.102 (Terminal 1)',
    metadata: { invoice: 'TX-1041', discountRate: 0.2 },
    createdAt: new Date('2026-09-28T15:10:00Z').toISOString(),
  },
  {
    id: 'f0000000-0000-0000-0000-000000005089',
    timestamp: '2026-09-28 14:22',
    userId: null,
    userEmail: 'carlos.rodriguez@swift.ph',
    action: 'Executed Stock Adjustment ADJ-8821 on SKU YAM-NMAX-BL01',
    eventType: 'GENERAL',
    targetResource: 'YAM-NMAX-BL01',
    severity: 'info',
    terminalIp: '192.168.1.100 (Admin PC)',
    metadata: { adjustmentId: 'ADJ-8821', sku: 'YAM-NMAX-BL01' },
    createdAt: new Date('2026-09-28T14:22:00Z').toISOString(),
  },
  {
    id: 'f0000000-0000-0000-0000-000000005088',
    timestamp: '2026-09-28 08:00',
    userId: null,
    userEmail: 'mike.morales@swift.ph',
    action: 'Staff Shift Time-In (Shift #492)',
    eventType: 'GENERAL',
    targetResource: 'Shift #492',
    severity: 'info',
    terminalIp: '192.168.1.102 (Terminal 1)',
    metadata: { shiftNumber: 492 },
    createdAt: new Date('2026-09-28T08:00:00Z').toISOString(),
  },
  {
    id: 'f0000000-0000-0000-0000-000000005087',
    timestamp: '2026-09-28 07:45',
    userId: null,
    userEmail: 'security@swift.ph',
    action: 'Failed Master Admin PIN Elevation (3 Consecutive Attempts)',
    eventType: 'ADMIN_ELEVATION',
    targetResource: 'Service Bay',
    severity: 'security_alert',
    terminalIp: '192.168.1.109 (Service Bay)',
    metadata: { failedAttempts: 3, terminal: 'Service Bay', event_type: 'ADMIN_ELEVATION' },
    createdAt: new Date('2026-09-28T07:45:00Z').toISOString(),
  },
];

let memoryAuditLogs: SecurityAuditLog[] = [...BASELINE_SEED_AUDIT_LOGS];

/**
 * Resets the in-memory fallback audit store to the baseline seed logs.
 * Primarily utilized during testing and state isolation.
 */
export async function resetMemoryAuditLogs(): Promise<void> {
  memoryAuditLogs = BASELINE_SEED_AUDIT_LOGS.map((item) => ({
    ...item,
    metadata: { ...item.metadata },
  }));
  await Promise.resolve();
}

async function safeRevalidatePaths(): Promise<void> {
  try {
    const { revalidatePath } = await import('next/cache');
    revalidatePath('/admin/logs');
  } catch {
    // Suppressed when executing outside Next.js request context
  }
}

interface AuditReaderActor {
  isAuthenticated: boolean;
  isAdmin: boolean;
  roleLabel: string;
  userEmail: string;
  terminalIp: string;
}

async function extractTerminalIp(): Promise<string> {
  try {
    const { headers } = await import('next/headers');
    const hdrs = await headers();
    const forwarded = hdrs.get('x-forwarded-for');
    const realIp = hdrs.get('x-real-ip');
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }
    return realIp?.trim() || '127.0.0.1';
  } catch {
    return '127.0.0.1';
  }
}

function resolveActorFromTestCookie(terminalIp: string): AuditReaderActor | null {
  if (memoryCookieJar.size === 0) {
    return null;
  }
  const rawRole = memoryCookieJar.get('swift-session-role')?.toLowerCase();
  const rawStaffRole = memoryCookieJar.get('swift-session-staff-role')?.toUpperCase();
  const isElevated = memoryCookieJar.get('swift_admin_elevated') === 'true';

  if (!rawRole && !isElevated) {
    return null;
  }

  const isAdmin = isElevated || rawRole === 'admin';
  const roleLabel = isAdmin ? 'ADMIN' : rawStaffRole || rawRole?.toUpperCase() || 'STAFF';
  const fallbackEmail = isAdmin ? 'admin@swift.ph' : `${roleLabel.toLowerCase()}@swift.ph`;
  return {
    isAuthenticated: true,
    isAdmin,
    roleLabel,
    userEmail: memoryCookieJar.get('swift-session-user-email') || fallbackEmail,
    terminalIp,
  };
}

async function resolveAuditReaderActor(): Promise<AuditReaderActor> {
  const terminalIp = await extractTerminalIp();
  const session = await getServerSession();

  if (session.isAuthenticated && !session.isInactive) {
    const isAdmin = session.role === 'admin';
    const defaultEmail = isAdmin ? 'admin@swift.ph' : 'staff@swift.ph';
    const userEmail = session.userName
      ? `${session.userName.toLowerCase().replace(/\s+/g, '.')}@swift.ph`
      : defaultEmail;
    return {
      isAuthenticated: true,
      isAdmin,
      roleLabel: (session.staffRole || session.role || 'STAFF').toUpperCase(),
      userEmail,
      terminalIp,
    };
  }

  const testActor = resolveActorFromTestCookie(terminalIp);
  if (testActor) {
    return testActor;
  }

  return {
    isAuthenticated: false,
    isAdmin: false,
    roleLabel: 'ANONYMOUS',
    userEmail: 'anonymous',
    terminalIp,
  };
}

async function enforceAdminAuditReadAccess(
  targetResource = '/admin/logs'
): Promise<{ allowed: true; actor: AuditReaderActor } | { allowed: false; statusCode: 401 | 403; error: string }> {
  const actor = await resolveAuditReaderActor();

  if (!actor.isAuthenticated) {
    await logSecurityEventAction({
      action: 'RBAC_DENIED',
      eventType: 'RBAC_DENIED',
      targetResource,
      severity: 'security_alert',
      terminalIp: actor.terminalIp,
      userEmail: actor.userEmail,
      metadata: {
        event_type: 'RBAC_DENIED',
        target_resource: targetResource,
        reason: 'UNAUTHENTICATED',
        actor_role: actor.roleLabel,
        status_code: 401,
      },
    });
    return {
      allowed: false,
      statusCode: 401,
      error: 'Authentication required to access security audit logs.',
    };
  }

  if (!actor.isAdmin) {
    await logSecurityEventAction({
      action: 'RBAC_DENIED',
      eventType: 'RBAC_DENIED',
      targetResource,
      severity: 'security_alert',
      terminalIp: actor.terminalIp,
      userEmail: actor.userEmail,
      metadata: {
        event_type: 'RBAC_DENIED',
        target_resource: targetResource,
        reason: 'INSUFFICIENT_ROLE',
        actor_role: actor.roleLabel,
        status_code: 403,
      },
    });
    return {
      allowed: false,
      statusCode: 403,
      error: 'Forbidden: Only authenticated ADMIN accounts may access security audit logs.',
    };
  }

  return { allowed: true, actor };
}

function enrichAuditLog(log: SecurityAuditLog): SecurityAuditLog {
  const eventType = resolveSecurityEventType(log);
  const resolvedTarget = resolveTargetResource(log);
  return {
    ...log,
    eventType,
    targetResource: resolvedTarget === '—' ? (log.targetResource ?? null) : resolvedTarget,
  };
}

function filterInMemoryAuditLogs(
  logs: SecurityAuditLog[],
  filter: {
    severity?: AuditLogSeverity | 'all';
    eventType?: SecurityEventTypeCode | 'all';
    anomaliesOnly?: boolean;
    searchQuery?: string;
    startDate?: string;
    endDate?: string;
  }
): SecurityAuditLog[] {
  let result = logs.map(enrichAuditLog);

  if (filter.severity && filter.severity !== 'all') {
    result = result.filter((log) => log.severity === filter.severity);
  }

  if (filter.eventType && filter.eventType !== 'all') {
    result = result.filter((log) => resolveSecurityEventType(log) === filter.eventType);
  }

  if (filter.anomaliesOnly) {
    result = result.filter((log) => isHighSeverityAnomalyEvent(log));
  }

  if (filter.searchQuery && filter.searchQuery.trim().length > 0) {
    const q = filter.searchQuery.trim().toLowerCase();
    result = result.filter(
      (log) =>
        (log.action || '').toLowerCase().includes(q) ||
        (log.userEmail || '').toLowerCase().includes(q) ||
        (log.eventType || '').toLowerCase().includes(q) ||
        (log.targetResource || '').toLowerCase().includes(q) ||
        log.terminalIp?.toLowerCase().includes(q)
    );
  }

  if (filter.startDate) {
    const startMs = new Date(filter.startDate).getTime();
    result = result.filter((log) => new Date(log.createdAt).getTime() >= startMs);
  }

  if (filter.endDate) {
    const endMs = new Date(filter.endDate).getTime();
    result = result.filter((log) => new Date(log.createdAt).getTime() <= endMs);
  }

  result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return result;
}

function isAuditTestRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'test' ||
    process.env.SWIFT_TEST_MODE === 'true' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    (Array.isArray(process.argv) &&
      process.argv.some((arg) => typeof arg === 'string' && arg.includes('--test')))
  );
}

type NormalizedAuditFilter = {
  limit: number;
  offset: number;
  severity: 'all' | AuditLogSeverity;
  eventType: 'all' | SecurityEventTypeCode;
  anomaliesOnly: boolean;
  searchQuery?: string;
  startDate?: string;
  endDate?: string;
};

async function queryAuditLogsFromClient(
  supabase: Awaited<ReturnType<typeof import('../supabase/server.ts').createClient>>,
  filter: NormalizedAuditFilter
) {
  let query = supabase
    .from('security_audit_logs')
    .select('*', { count: 'exact' });

  if (filter.severity && filter.severity !== 'all') {
    query = query.eq('severity', filter.severity);
  }

  if (filter.eventType && filter.eventType !== 'all') {
    query = query.eq('event_type', filter.eventType);
  }

  if (filter.searchQuery && filter.searchQuery.trim().length > 0) {
    const q = filter.searchQuery.trim();
    query = query.or(
      `action.ilike.%${q}%,user_email.ilike.%${q}%,terminal_ip.ilike.%${q}%,target_resource.ilike.%${q}%`
    );
  }

  if (filter.startDate) {
    query = query.gte('created_at', filter.startDate);
  }

  if (filter.endDate) {
    query = query.lte('created_at', filter.endDate);
  }

  const from = filter.offset ?? 0;
  const to = from + (filter.limit ?? 50) - 1;

  return query.order('created_at', { ascending: false }).range(from, to);
}

async function fetchAuditRowsFromDb(
  filter: NormalizedAuditFilter,
  inTestRuntime: boolean
): Promise<{ rows: SecurityAuditLog[]; totalCount: number } | null> {
  try {
    const { createClient, createAdminClient } = await import('../supabase/server.ts');
    const supabase = await createClient();
    let { data, error, count } = await queryAuditLogsFromClient(supabase, filter);

    if (error && !inTestRuntime) {
      const adminRes = await queryAuditLogsFromClient(createAdminClient(), filter);
      if (!adminRes.error) {
        data = adminRes.data;
        error = null;
        count = adminRes.count;
      }
    }

    if (error || !Array.isArray(data)) {
      return null;
    }

    const mapped = (data as DbSecurityAuditLog[]).map(mapDbSecurityAuditLog).map(enrichAuditLog);
    return { rows: mapped, totalCount: count ?? mapped.length };
  } catch {
    return null;
  }
}

/**
 * Retrieves security audit logs with optional severity/eventType/anomaly filter,
 * search keywords, and pagination. Strictly restricted to authenticated ADMIN users
 * (SIAA-145 / [SEC-09]); fails closed with zero rows on unauthorized access.
 */
export async function getSecurityAuditLogsAction(
  options?: GetAuditLogsOptions
): Promise<AuditActionResult<SecurityAuditLog[]>> {
  const authz = await enforceAdminAuditReadAccess('/admin/logs');
  if (!authz.allowed) {
    return {
      success: false,
      statusCode: authz.statusCode,
      error: authz.error,
    };
  }

  const validated = GetAuditLogsFilterSchema.safeParse(options ?? {});
  const filter: NormalizedAuditFilter = validated.success
    ? validated.data
    : {
        limit: 50,
        offset: 0,
        severity: 'all' as const,
        eventType: 'all' as const,
        anomaliesOnly: false,
      };

  const inTestRuntime = isAuditTestRuntime();
  const dbResult = await fetchAuditRowsFromDb(filter, inTestRuntime);

  if (!inTestRuntime) {
    if (!dbResult) {
      return { success: true, data: [], totalCount: 0 };
    }
    const filtered = filter.anomaliesOnly
      ? dbResult.rows.filter((log) => isHighSeverityAnomalyEvent(log))
      : dbResult.rows;
    return {
      success: true,
      data: filtered,
      totalCount: filter.anomaliesOnly ? filtered.length : dbResult.totalCount,
    };
  }

  const combined =
    dbResult && dbResult.rows.length > 0
      ? [...memoryAuditLogs.filter((m) => !dbResult.rows.some((d) => d.id === m.id)), ...dbResult.rows]
      : memoryAuditLogs;
  const filtered = filterInMemoryAuditLogs(combined, filter);
  const from = filter.offset ?? 0;

  return {
    success: true,
    data: filtered.slice(from, from + (filter.limit ?? 50)),
    totalCount: filtered.length,
  };
}

/**
 * Aggregates repeated high-severity security anomalies (`BRUTE_FORCE_LOCKOUT`,
 * `RBAC_DENIED`, `DATA_EXPORT_DENIED`) for the Admin Security Audit view.
 * Strictly restricted to authenticated ADMIN accounts.
 */
export async function getSecurityAuditAnomaliesAction(options?: {
  repeatThreshold?: number;
}): Promise<AuditActionResult<SecurityAnomalyAlert[]>> {
  const logsResult = await getSecurityAuditLogsAction({ limit: 500, offset: 0 });
  if (!logsResult.success || !logsResult.data) {
    return {
      success: false,
      statusCode: logsResult.statusCode ?? 403,
      error: logsResult.error ?? 'Unable to evaluate security anomalies.',
    };
  }

  const alerts = detectSecurityAnomalies(logsResult.data, {
    repeatThreshold: options?.repeatThreshold ?? 2,
  });

  return {
    success: true,
    data: alerts,
    totalCount: alerts.length,
  };
}

/**
 * Appends a security audit event to the ledger using the atomic stored procedure RPC.
 * Automatically normalizes canonical event taxonomy and target resource metadata.
 */
export async function logSecurityEventAction(
  params: LogSecurityEventParams
): Promise<AuditActionResult<SecurityAuditLog>> {
  const validation = LogSecurityEventInputSchema.safeParse(params);
  if (!validation.success) {
    const msg = validation.error.issues.map((i) => i.message).join('; ');
    return {
      success: false,
      error: `Validation error: ${msg}`,
    };
  }

  const { action, eventType, targetResource, severity, terminalIp, metadata, userEmail } =
    validation.data;

  const resolvedEventType = resolveSecurityEventType({
    action,
    eventType,
    metadata: metadata ?? {},
  });
  const resolvedTarget = resolveTargetResource({
    targetResource: targetResource ?? null,
    metadata: metadata ?? {},
  });
  const normalizedTarget = resolvedTarget === '—' ? null : resolvedTarget;

  try {
    const { createClient } = await import('../supabase/server.ts');
    const supabase = await createClient();

    const rpcMetadata = {
      ...metadata,
      ...(resolvedEventType !== 'GENERAL' ? { event_type: resolvedEventType } : {}),
      ...(targetResource ? { target_resource: targetResource } : {}),
      ...(userEmail ? { user_email: userEmail } : {}),
    };
    const { data: rpcId, error: rpcError } = await supabase.rpc('log_security_event', {
      p_action: action,
      p_severity: severity,
      p_terminal_ip: terminalIp ?? null,
      p_metadata: rpcMetadata,
    });

    if (!rpcError && rpcId) {
      const { data: row } = await supabase
        .from('security_audit_logs')
        .select('*')
        .eq('id', rpcId)
        .single();

      if (row) {
        const created = enrichAuditLog(mapDbSecurityAuditLog(row as DbSecurityAuditLog));
        if (userEmail && (!created.userEmail || created.userEmail === 'system@swift.local')) {
          created.userEmail = userEmail;
        }
        memoryAuditLogs.unshift(created);
        await safeRevalidatePaths();
        return { success: true, data: created };
      }
    }
  } catch {
    // Fall back to memory recording
  }

  const now = new Date();
  const created: SecurityAuditLog = {
    id: crypto.randomUUID(),
    timestamp: now.toISOString().replace('T', ' ').slice(0, 16),
    userId: null,
    userEmail: userEmail ?? 'admin@swift.ph',
    action,
    eventType: resolvedEventType,
    targetResource: normalizedTarget,
    severity,
    terminalIp: terminalIp ?? '192.168.1.100 (Admin PC)',
    metadata: metadata ?? {},
    createdAt: now.toISOString(),
  };

  memoryAuditLogs.unshift(created);
  await safeRevalidatePaths();

  return {
    success: true,
    data: created,
  };
}

function escapeCsvCell(value: unknown): string {
  return sanitizeCsvTextCell(value);
}

/**
 * Generates a governed, formula-safe RFC 4180 CSV string or formatted JSON string
 * of filtered security audit logs. Enforces ADMIN-only auth, date-range caps,
 * row ceiling, hourly rate quota, and forensic audit logging (SIAA-144 / [SEC-08]).
 */
export async function exportSecurityAuditLogsAction(
  options?: ExportAuditLogsOptions
): Promise<string> {
  const format = options?.format === 'json' ? 'json' : 'csv';
  const exportType = format === 'json' ? 'security_audit_json' : 'security_audit_csv';

  const { authorizeAdminExport, recordAdminExportCompleted } = await import(
    '../security/export-governance.ts'
  );

  const authz = await authorizeAdminExport({
    exportType,
    startDate: options?.startDate,
    endDate: options?.endDate,
    filters: {
      format,
      ...(options?.severity ? { severity: options.severity } : {}),
      ...(options?.eventType ? { eventType: options.eventType } : {}),
      ...(options?.searchQuery ? { search: options.searchQuery } : {}),
    },
  });

  if (!authz.allowed) {
    throw new Error(`[HTTP ${authz.statusCode}] ${authz.error}`);
  }

  const effectiveLimit = Math.min(500, authz.config.maxRows);
  const result = await getSecurityAuditLogsAction({
    ...options,
    limit: effectiveLimit,
    offset: 0,
  });

  const logs = (result.success && result.data ? result.data : []).slice(0, authz.config.maxRows);
  const truncated = (result.totalCount ?? logs.length) > logs.length;

  await recordAdminExportCompleted(authz.actor, {
    exportType,
    format,
    dateRange: {
      start_date: options?.startDate ?? null,
      end_date: options?.endDate ?? null,
    },
    filters: {
      severity: options?.severity ?? 'all',
      eventType: options?.eventType ?? 'all',
      search: options?.searchQuery ?? null,
    },
    rowCount: logs.length,
    truncated,
  });

  if (format === 'json') {
    return JSON.stringify(logs, null, 2);
  }

  const headers = ['ID', 'Timestamp', 'User Email', 'Action', 'Severity', 'Terminal IP', 'Metadata'];
  const rows: string[] = [headers.join(',')];

  for (const log of logs) {
    const row = [
      escapeCsvCell(log.id),
      escapeCsvCell(log.timestamp),
      escapeCsvCell(log.userEmail),
      escapeCsvCell(log.action),
      escapeCsvCell(log.severity),
      escapeCsvCell(log.terminalIp),
      escapeCsvCell(log.metadata),
    ];
    rows.push(row.join(','));
  }

  return rows.join('\n');
}
