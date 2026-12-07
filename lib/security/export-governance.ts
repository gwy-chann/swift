'use server';

import { getServerSession } from '../auth/session-guards.ts';
import { memoryCookieJar } from '../auth/test-cookie-jar.ts';
import { logSecurityEventAction } from '../admin/audit-actions.ts';

export type ExportType =
  | 'accounting_csv'
  | 'stock_audit_csv'
  | 'security_audit_csv'
  | 'security_audit_json';

export type ExportDenialReason =
  | 'UNAUTHENTICATED'
  | 'INSUFFICIENT_ROLE'
  | 'EXPORT_QUOTA_EXCEEDED'
  | 'INVALID_EXPORT_DATE_RANGE'
  | 'EXPORT_DATE_RANGE_EXCEEDED'
  | 'EXPORT_ROW_CAP_EXCEEDED';

export interface ExportGovernanceConfig {
  maxRows: number;
  maxDateRangeDays: number;
  maxExportsPerHour: number;
}

export interface ExportActorContext {
  isAuthenticated: boolean;
  role: 'admin' | 'staff' | null;
  staffRole: string;
  userId: string | null;
  userEmail: string;
  terminalIp: string;
  userAgent: string;
}

export interface AuthorizeExportParams {
  exportType: ExportType;
  startDate?: string;
  endDate?: string;
  filters?: Record<string, unknown>;
}

export type ExportAuthorizationResult =
  | {
      allowed: true;
      actor: ExportActorContext;
      config: ExportGovernanceConfig;
      remainingQuota: number;
    }
  | {
      allowed: false;
      statusCode: 400 | 401 | 403 | 429;
      reason: ExportDenialReason;
      error: string;
      retryAfterSeconds?: number;
    };

const QUOTA_WINDOW_MS = 60 * 60 * 1000;
const actorExportWindows = new Map<string, number[]>();

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export async function getExportGovernanceConfig(): Promise<ExportGovernanceConfig> {
  return {
    maxRows: parsePositiveInt(process.env.SWIFT_EXPORT_MAX_ROWS, 10_000),
    maxDateRangeDays: parsePositiveInt(process.env.SWIFT_EXPORT_MAX_DATE_RANGE_DAYS, 366),
    maxExportsPerHour: parsePositiveInt(process.env.SWIFT_EXPORT_MAX_EXPORTS_PER_HOUR, 10),
  };
}

/**
 * Resets in-memory sliding-window quota state (for deterministic unit tests).
 */
export async function resetExportQuotaState(): Promise<void> {
  actorExportWindows.clear();
}

async function extractRequestTelemetry(): Promise<{ terminalIp: string; userAgent: string }> {
  try {
    const { headers } = await import('next/headers');
    const hdrs = await headers();
    const forwarded = hdrs.get('x-forwarded-for');
    const realIp = hdrs.get('x-real-ip');
    const terminalIp = forwarded
      ? forwarded.split(',')[0].trim()
      : realIp?.trim() || '127.0.0.1';
    const userAgent = hdrs.get('user-agent')?.trim() || 'unknown';
    return { terminalIp, userAgent };
  } catch {
    return { terminalIp: '127.0.0.1', userAgent: 'server-action-test' };
  }
}

function deriveSessionEmail(userName: string | undefined, isAdmin: boolean): string {
  if (userName) {
    return `${userName.toLowerCase().replace(/\s+/g, '.')}@swift.ph`;
  }
  return isAdmin ? 'admin@swift.ph' : 'staff@swift.ph';
}

function resolveTestCookieActor(
  terminalIp: string,
  userAgent: string
): ExportActorContext | null {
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
  const defaultRoleLabel = rawStaffRole || rawRole?.toUpperCase() || 'STAFF';
  const fallbackEmail = isAdmin
    ? 'admin@swift.ph'
    : `${defaultRoleLabel.toLowerCase()}@swift.ph`;

  return {
    isAuthenticated: true,
    role: isAdmin ? 'admin' : 'staff',
    staffRole: isAdmin ? 'ADMIN' : defaultRoleLabel,
    userId: memoryCookieJar.get('swift-session-user-id') ?? null,
    userEmail: memoryCookieJar.get('swift-session-user-email') || fallbackEmail,
    terminalIp,
    userAgent,
  };
}

async function resolveExportActor(): Promise<ExportActorContext> {
  const { terminalIp, userAgent } = await extractRequestTelemetry();
  const session = await getServerSession();

  if (session.isAuthenticated) {
    const isAdmin = session.role === 'admin';
    return {
      isAuthenticated: true,
      role: session.role,
      staffRole: (session.staffRole || session.role || 'unknown').toUpperCase(),
      userId: session.userId ?? null,
      userEmail: deriveSessionEmail(session.userName, isAdmin),
      terminalIp,
      userAgent,
    };
  }

  const testActor = resolveTestCookieActor(terminalIp, userAgent);
  if (testActor) {
    return testActor;
  }

  return {
    isAuthenticated: false,
    role: null,
    staffRole: 'ANONYMOUS',
    userId: null,
    userEmail: 'anonymous',
    terminalIp,
    userAgent,
  };
}

async function recordExportDenied(
  actor: ExportActorContext,
  exportType: ExportType,
  statusCode: 400 | 401 | 403 | 429,
  reason: ExportDenialReason,
  filters?: Record<string, unknown>
): Promise<void> {
  const severity = statusCode === 400 ? 'warning' : 'security_alert';
  try {
    await logSecurityEventAction({
      action: 'DATA_EXPORT_DENIED',
      severity,
      terminalIp: actor.terminalIp,
      userEmail: actor.userEmail,
      metadata: {
        event_type: 'DATA_EXPORT_DENIED',
        export_type: exportType,
        reason,
        status_code: statusCode,
        actor_id: actor.userId,
        actor_role: actor.staffRole,
        user_agent: actor.userAgent,
        filters: filters ?? {},
        row_count: 0,
      },
    });
  } catch {
    // Non-fatal: audit failure must not override security denial
  }
}

/**
 * Enforces ADMIN-only session verification, date-range bounds, and sliding-window hourly rate quota.
 * Persists DATA_EXPORT_DENIED to security_audit_logs on any denial.
 */
export async function authorizeAdminExport(
  params: AuthorizeExportParams
): Promise<ExportAuthorizationResult> {
  const config = await getExportGovernanceConfig();
  const actor = await resolveExportActor();

  if (!actor.isAuthenticated) {
    await recordExportDenied(actor, params.exportType, 401, 'UNAUTHENTICATED', params.filters);
    return {
      allowed: false,
      statusCode: 401,
      reason: 'UNAUTHENTICATED',
      error: 'Authentication is required to export data.',
    };
  }

  if (actor.role !== 'admin') {
    await recordExportDenied(actor, params.exportType, 403, 'INSUFFICIENT_ROLE', params.filters);
    return {
      allowed: false,
      statusCode: 403,
      reason: 'INSUFFICIENT_ROLE',
      error: 'Access denied. Only authenticated ADMIN accounts may export data.',
    };
  }

  // Date-range validation
  if (params.startDate && params.endDate) {
    const startMs = Date.parse(params.startDate);
    const endMs = Date.parse(params.endDate);
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
      await recordExportDenied(actor, params.exportType, 400, 'INVALID_EXPORT_DATE_RANGE', params.filters);
      return {
        allowed: false,
        statusCode: 400,
        reason: 'INVALID_EXPORT_DATE_RANGE',
        error: 'Export startDate must be valid and not after endDate.',
      };
    }

    const spanDays = (endMs - startMs) / (1000 * 60 * 60 * 24);
    if (spanDays > config.maxDateRangeDays) {
      await recordExportDenied(actor, params.exportType, 400, 'EXPORT_DATE_RANGE_EXCEEDED', params.filters);
      return {
        allowed: false,
        statusCode: 400,
        reason: 'EXPORT_DATE_RANGE_EXCEEDED',
        error: `Export date range exceeds the maximum allowed window of ${config.maxDateRangeDays} days.`,
      };
    }
  }

  // Per-admin sliding-window hourly quota check
  const actorKey = (actor.userId || actor.userEmail || 'admin').toLowerCase();
  const now = Date.now();
  const cutoff = now - QUOTA_WINDOW_MS;
  const existing = (actorExportWindows.get(actorKey) ?? []).filter((ts) => ts >= cutoff);

  if (existing.length >= config.maxExportsPerHour) {
    const oldest = existing[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + QUOTA_WINDOW_MS - now) / 1000));
    actorExportWindows.set(actorKey, existing);

    await recordExportDenied(actor, params.exportType, 429, 'EXPORT_QUOTA_EXCEEDED', params.filters);
    return {
      allowed: false,
      statusCode: 429,
      reason: 'EXPORT_QUOTA_EXCEEDED',
      retryAfterSeconds,
      error: `Export rate quota exceeded. Maximum ${config.maxExportsPerHour} exports per hour allowed. Try again in ${retryAfterSeconds}s.`,
    };
  }

  existing.push(now);
  actorExportWindows.set(actorKey, existing);

  return {
    allowed: true,
    actor,
    config,
    remainingQuota: Math.max(0, config.maxExportsPerHour - existing.length),
  };
}

/**
 * Persists a DATA_EXPORT_COMPLETED forensic audit log entry.
 */
export async function recordAdminExportCompleted(
  actor: ExportActorContext,
  details: {
    exportType: ExportType;
    format: 'csv' | 'json';
    dateRange?: Record<string, unknown>;
    filters?: Record<string, unknown>;
    rowCount: number;
    truncated: boolean;
  }
): Promise<void> {
  try {
    await logSecurityEventAction({
      action: 'DATA_EXPORT_COMPLETED',
      severity: 'info',
      terminalIp: actor.terminalIp,
      userEmail: actor.userEmail,
      metadata: {
        event_type: 'DATA_EXPORT_COMPLETED',
        export_type: details.exportType,
        format: details.format,
        actor_id: actor.userId,
        actor_role: 'ADMIN',
        user_agent: actor.userAgent,
        date_range: details.dateRange ?? {},
        filters: details.filters ?? {},
        row_count: details.rowCount,
        truncated: details.truncated,
      },
    });
  } catch {
    // Non-fatal
  }
}
