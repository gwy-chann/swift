/**
 * Canonical Security Audit Event Taxonomy & Anomaly Detection Engine
 * (SIAA-145 / [SEC-09])
 *
 * Pure, isomorphic module shared across Next.js Server Actions, API routes,
 * and Admin Security Audit UI components. Mirrors Java's
 * `com.swift.common.security.SecurityEventType`.
 */

import type { AuditLogSeverity, SecurityAuditLog } from '../types/audit.ts';

export const CANONICAL_SECURITY_EVENT_TYPES = [
  'AUTH_FAILURE',
  'BRUTE_FORCE_LOCKOUT',
  'RBAC_DENIED',
  'ADMIN_ELEVATION',
  'ROLE_CHANGED',
  'DATA_EXPORT_COMPLETED',
  'DATA_EXPORT_DENIED',
] as const;

export const ALL_SECURITY_EVENT_TYPES = [
  ...CANONICAL_SECURITY_EVENT_TYPES,
  'GENERAL',
] as const;

export const HIGH_SEVERITY_ANOMALY_EVENT_TYPES = [
  'BRUTE_FORCE_LOCKOUT',
  'RBAC_DENIED',
  'DATA_EXPORT_DENIED',
] as const;

export type CanonicalSecurityEventType = (typeof CANONICAL_SECURITY_EVENT_TYPES)[number];
export type SecurityEventType = (typeof ALL_SECURITY_EVENT_TYPES)[number];
export type HighSeverityAnomalyEventType = (typeof HIGH_SEVERITY_ANOMALY_EVENT_TYPES)[number];

export interface SecurityEventTaxonomyMeta {
  readonly code: SecurityEventType;
  readonly label: string;
  readonly defaultSeverity: AuditLogSeverity;
  readonly isHighSeverityAnomaly: boolean;
}

export const SECURITY_EVENT_TAXONOMY: Record<SecurityEventType, SecurityEventTaxonomyMeta> = {
  AUTH_FAILURE: {
    code: 'AUTH_FAILURE',
    label: 'Auth Failure',
    defaultSeverity: 'warning',
    isHighSeverityAnomaly: false,
  },
  BRUTE_FORCE_LOCKOUT: {
    code: 'BRUTE_FORCE_LOCKOUT',
    label: 'Brute-Force Lockout',
    defaultSeverity: 'security_alert',
    isHighSeverityAnomaly: true,
  },
  RBAC_DENIED: {
    code: 'RBAC_DENIED',
    label: 'RBAC Denied',
    defaultSeverity: 'security_alert',
    isHighSeverityAnomaly: true,
  },
  ADMIN_ELEVATION: {
    code: 'ADMIN_ELEVATION',
    label: 'Admin Elevation',
    defaultSeverity: 'warning',
    isHighSeverityAnomaly: false,
  },
  ROLE_CHANGED: {
    code: 'ROLE_CHANGED',
    label: 'Role Changed',
    defaultSeverity: 'warning',
    isHighSeverityAnomaly: false,
  },
  DATA_EXPORT_COMPLETED: {
    code: 'DATA_EXPORT_COMPLETED',
    label: 'Export Completed',
    defaultSeverity: 'info',
    isHighSeverityAnomaly: false,
  },
  DATA_EXPORT_DENIED: {
    code: 'DATA_EXPORT_DENIED',
    label: 'Export Denied',
    defaultSeverity: 'security_alert',
    isHighSeverityAnomaly: true,
  },
  GENERAL: {
    code: 'GENERAL',
    label: 'Operational Event',
    defaultSeverity: 'info',
    isHighSeverityAnomaly: false,
  },
};

export interface SecurityAnomalyAlert {
  eventType: HighSeverityAnomalyEventType;
  label: string;
  count: number;
  threshold: number;
  severity: 'security_alert';
  latestTimestamp: string;
  actors: string[];
  terminalIps: string[];
  targetResources: string[];
  summary: string;
}

export interface AnomalyDetectionOptions {
  /** Minimum occurrences of a high-severity event type to trigger an anomaly alert. Defaults to 2. */
  repeatThreshold?: number;
}

const CANONICAL_SET = new Set<string>(CANONICAL_SECURITY_EVENT_TYPES);
const ANOMALY_SET = new Set<string>(HIGH_SEVERITY_ANOMALY_EVENT_TYPES);

/**
 * Normalizes any raw event code or action string into the canonical SecurityEventType taxonomy.
 * Recognizes `EXPORT_DENIED` as an alias for `DATA_EXPORT_DENIED`.
 */
export function normalizeSecurityEventType(raw?: string | null): SecurityEventType {
  if (!raw || typeof raw !== 'string') return 'GENERAL';
  const upper = raw.trim().toUpperCase();
  if (!upper) return 'GENERAL';

  if (CANONICAL_SET.has(upper)) {
    return upper as CanonicalSecurityEventType;
  }

  if (upper === 'EXPORT_DENIED' || upper.includes('DATA_EXPORT_DENIED') || upper.includes('EXPORT_DENIED')) {
    return 'DATA_EXPORT_DENIED';
  }
  if (upper.includes('DATA_EXPORT_COMPLETED')) {
    return 'DATA_EXPORT_COMPLETED';
  }
  if (upper.includes('BRUTE_FORCE_LOCKOUT') || upper.includes('LOCKOUT')) {
    return 'BRUTE_FORCE_LOCKOUT';
  }
  if (upper.includes('RBAC_DENIED') || upper.includes('ACCESS DENIED') || upper.includes('FORBIDDEN')) {
    return 'RBAC_DENIED';
  }
  if (upper.includes('ADMIN_ELEVATION') || upper.includes('ELEVATION')) {
    return 'ADMIN_ELEVATION';
  }
  if (upper.includes('ROLE_CHANGED') || upper.includes('ROLE CHANGE') || upper.includes('PERMISSION')) {
    return 'ROLE_CHANGED';
  }
  if (upper.includes('AUTH_FAILURE') || upper.includes('LOGIN FAIL') || upper.includes('INVALID CREDENTIAL')) {
    return 'AUTH_FAILURE';
  }

  return 'GENERAL';
}

/**
 * Resolves the canonical SecurityEventType for an audit log entry.
 */
export function resolveSecurityEventType(
  log: Pick<SecurityAuditLog, 'action' | 'metadata' | 'eventType'>
): SecurityEventType {
  if (log.eventType && log.eventType !== 'GENERAL') {
    return normalizeSecurityEventType(log.eventType);
  }
  const meta = log.metadata ?? {};
  let metaEvent: string | undefined;
  if (typeof meta.event_type === 'string') {
    metaEvent = meta.event_type;
  } else if (typeof meta.eventType === 'string') {
    metaEvent = meta.eventType;
  }

  if (metaEvent) {
    const resolved = normalizeSecurityEventType(metaEvent);
    if (resolved !== 'GENERAL') return resolved;
  }

  return normalizeSecurityEventType(log.action);
}

/**
 * Resolves the target resource (URI, export type, SKU, invoice, or account) for display & forensics.
 */
export function resolveTargetResource(
  log: Pick<SecurityAuditLog, 'metadata' | 'targetResource'>
): string {
  if (log.targetResource && log.targetResource.trim().length > 0) {
    return log.targetResource.trim();
  }

  const meta = log.metadata ?? {};
  const candidateKeys = [
    'target_resource',
    'targetResource',
    'uri',
    'endpoint',
    'export_type',
    'resource',
    'targetUserEmail',
    'sku',
    'invoice',
    'terminal',
  ];

  for (const key of candidateKeys) {
    const val = meta[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }

  return '—';
}

export function isHighSeverityAnomalyEvent(
  log: Pick<SecurityAuditLog, 'action' | 'metadata' | 'eventType' | 'severity'>
): boolean {
  const eventType = resolveSecurityEventType(log);
  return ANOMALY_SET.has(eventType) || log.severity === 'security_alert';
}

interface AnomalyBucket {
  count: number;
  latestTimestamp: string;
  latestMs: number;
  actors: Set<string>;
  ips: Set<string>;
  resources: Set<string>;
}

function recordLogInAnomalyBucket(
  buckets: Map<HighSeverityAnomalyEventType, AnomalyBucket>,
  log: SecurityAuditLog
): void {
  const eventType = resolveSecurityEventType(log);
  if (!ANOMALY_SET.has(eventType)) return;

  const anomalyType = eventType as HighSeverityAnomalyEventType;
  const ts = log.createdAt || log.timestamp;
  const ms = Number.isFinite(Date.parse(ts)) ? Date.parse(ts) : 0;

  let bucket = buckets.get(anomalyType);
  if (!bucket) {
    bucket = {
      count: 0,
      latestTimestamp: log.timestamp || log.createdAt,
      latestMs: ms,
      actors: new Set<string>(),
      ips: new Set<string>(),
      resources: new Set<string>(),
    };
    buckets.set(anomalyType, bucket);
  }

  bucket.count += 1;
  if (ms >= bucket.latestMs) {
    bucket.latestMs = ms;
    bucket.latestTimestamp = log.timestamp || log.createdAt;
  }
  if (log.userEmail) bucket.actors.add(log.userEmail);
  if (log.terminalIp) bucket.ips.add(log.terminalIp);
  const resource = resolveTargetResource(log);
  if (resource && resource !== '—') bucket.resources.add(resource);
}

/**
 * Aggregates repeated high-severity anomaly events (`BRUTE_FORCE_LOCKOUT`,
 * `RBAC_DENIED`, `DATA_EXPORT_DENIED`) into actionable alerts for the Admin view.
 */
export function detectSecurityAnomalies(
  logs: readonly SecurityAuditLog[],
  options?: AnomalyDetectionOptions
): SecurityAnomalyAlert[] {
  const threshold = Math.max(1, options?.repeatThreshold ?? 2);
  const buckets = new Map<HighSeverityAnomalyEventType, AnomalyBucket>();

  for (const log of logs) {
    recordLogInAnomalyBucket(buckets, log);
  }

  const alerts: SecurityAnomalyAlert[] = [];
  for (const [eventType, bucket] of buckets.entries()) {
    if (bucket.count < threshold) continue;
    const meta = SECURITY_EVENT_TAXONOMY[eventType];
    const actors = Array.from(bucket.actors);

    alerts.push({
      eventType,
      label: meta.label,
      count: bucket.count,
      threshold,
      severity: 'security_alert',
      latestTimestamp: bucket.latestTimestamp,
      actors,
      terminalIps: Array.from(bucket.ips),
      targetResources: Array.from(bucket.resources),
      summary: `${bucket.count} repeated ${meta.label} (${eventType}) events detected across ${Math.max(1, actors.length)} actor(s)`,
    });
  }

  alerts.sort((a, b) => b.count - a.count);
  return alerts;
}
