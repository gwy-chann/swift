import { z } from 'zod';

/**
 * Canonical Export Governance Policy Contract (SIAA-144 / [SEC-08]).
 */
export const DEFAULT_EXPORT_GOVERNANCE_POLICY = {
  maxRowsPerExport: 10_000,
  maxDateRangeDays: 366,
  maxExportsPerHour: 10,
  quotaWindowMs: 60 * 60 * 1000,
} as const;

export const ExportEventTypeSchema = z.enum([
  'DATA_EXPORT_COMPLETED',
  'DATA_EXPORT_DENIED',
]);

export type ExportEventType = z.infer<typeof ExportEventTypeSchema>;

export const ExportTypeSchema = z.enum([
  'accounting_csv',
  'stock_audit_csv',
  'security_audit_csv',
  'security_audit_json',
  'benchmark_csv',
]);

export type ExportType = z.infer<typeof ExportTypeSchema>;

export const ExportDenialReasonSchema = z.enum([
  'UNAUTHENTICATED',
  'INSUFFICIENT_ROLE',
  'EXPORT_QUOTA_EXCEEDED',
  'INVALID_EXPORT_DATE_RANGE',
  'EXPORT_DATE_RANGE_EXCEEDED',
  'EXPORT_ROW_CAP_EXCEEDED',
]);

export type ExportDenialReason = z.infer<typeof ExportDenialReasonSchema>;

export const ExportGovernanceDecisionSchema = z.discriminatedUnion('allowed', [
  z.object({
    allowed: z.literal(true),
    actorId: z.string().nullable(),
    actorEmail: z.string(),
    actorRole: z.literal('ADMIN'),
    terminalIp: z.string(),
    userAgent: z.string(),
    remainingQuota: z.number().int().nonnegative(),
  }),
  z.object({
    allowed: z.literal(false),
    statusCode: z.union([z.literal(400), z.literal(401), z.literal(403), z.literal(429)]),
    reason: ExportDenialReasonSchema,
    error: z.string(),
    retryAfterSeconds: z.number().int().positive().optional(),
  }),
]);

export type ExportGovernanceDecision = z.infer<typeof ExportGovernanceDecisionSchema>;
