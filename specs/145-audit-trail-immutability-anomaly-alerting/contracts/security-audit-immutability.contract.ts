import { z } from 'zod';

/**
 * Canonical Security Event Taxonomy Contract (SIAA-145 / [SEC-09])
 * Shared between Next.js (TypeScript) and Spring Boot (Java SecurityEventType).
 */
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

export const SecurityEventTypeSchema = z.enum(ALL_SECURITY_EVENT_TYPES);
export type SecurityEventType = z.infer<typeof SecurityEventTypeSchema>;

export const HighSeverityAnomalyEventTypeSchema = z.enum(HIGH_SEVERITY_ANOMALY_EVENT_TYPES);
export type HighSeverityAnomalyEventType = z.infer<typeof HighSeverityAnomalyEventTypeSchema>;

export const SecurityAnomalyAlertSchema = z.object({
  eventType: HighSeverityAnomalyEventTypeSchema,
  count: z.number().int().min(1),
  severity: z.literal('security_alert'),
  threshold: z.number().int().min(1),
  latestTimestamp: z.string(),
  actors: z.array(z.string()),
  terminalIps: z.array(z.string()),
  targetResources: z.array(z.string()),
  summary: z.string(),
});
export type SecurityAnomalyAlert = z.infer<typeof SecurityAnomalyAlertSchema>;
