/**
 * Forensic Security Audit Logs Type Definitions
 * Source of truth: Jira SIAA-62 (STORY-7.9) & supabase/migrations/20261012000003_security_audit_logs.sql
 */

export type AuditLogSeverity = 'info' | 'warning' | 'security_alert';

export type SecurityEventTypeCode =
  | 'AUTH_FAILURE'
  | 'BRUTE_FORCE_LOCKOUT'
  | 'RBAC_DENIED'
  | 'ADMIN_ELEVATION'
  | 'ROLE_CHANGED'
  | 'DATA_EXPORT_COMPLETED'
  | 'DATA_EXPORT_DENIED'
  | 'GENERAL';

/**
 * Raw database row shape for public.security_audit_logs
 */
export interface DbSecurityAuditLog {
  id: string;
  timestamp: string;
  user_id: string | null;
  user_email: string;
  action: string;
  event_type?: SecurityEventTypeCode | string | null;
  target_resource?: string | null;
  severity: AuditLogSeverity;
  terminal_ip: string | null;
  metadata: Record<string, unknown>;
  prev_hash?: string | null;
  entry_hash?: string | null;
  created_at: string;
}

/**
 * Domain entity model for application layers and UI rendering
 */
export interface SecurityAuditLog {
  id: string;
  timestamp: string;
  userId?: string | null;
  userEmail: string;
  action: string;
  eventType?: SecurityEventTypeCode;
  targetResource?: string | null;
  severity: AuditLogSeverity;
  terminalIp?: string | null;
  metadata: Record<string, unknown>;
  entryHash?: string | null;
  createdAt: string;
}

export interface GetAuditLogsOptions {
  severity?: AuditLogSeverity | 'all';
  eventType?: SecurityEventTypeCode | 'all';
  anomaliesOnly?: boolean;
  searchQuery?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}

export interface ExportAuditLogsOptions extends GetAuditLogsOptions {
  format?: 'csv' | 'json';
}

export interface LogSecurityEventParams {
  action: string;
  eventType?: SecurityEventTypeCode;
  targetResource?: string | null;
  severity: AuditLogSeverity;
  terminalIp?: string | null;
  metadata?: Record<string, unknown>;
  userEmail?: string;
}

export interface AuditActionResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  statusCode?: number;
  totalCount?: number;
}

/**
 * Translates a raw database security audit row into the domain SecurityAuditLog entity.
 */
export function mapDbSecurityAuditLog(row: DbSecurityAuditLog): SecurityAuditLog {
  const meta = typeof row.metadata === 'object' && row.metadata !== null ? (row.metadata as Record<string, unknown>) : {};
  let resolvedEmail = row.user_email || 'system@swift.local';

  if (resolvedEmail === 'system@swift.local') {
    if (typeof meta.userName === 'string') {
      resolvedEmail = meta.userName;
    } else if (typeof meta.userEmail === 'string') {
      resolvedEmail = meta.userEmail;
    } else if (typeof meta.user_email === 'string') {
      resolvedEmail = meta.user_email;
    }
  }

  return {
    id: row.id,
    timestamp: row.timestamp,
    userId: row.user_id,
    userEmail: resolvedEmail,
    action: row.action,
    eventType: (row.event_type as SecurityEventTypeCode | undefined) ?? undefined,
    targetResource: row.target_resource ?? null,
    severity: row.severity,
    terminalIp: row.terminal_ip,
    metadata: meta,
    entryHash: row.entry_hash ?? null,
    createdAt: row.created_at,
  };
}
