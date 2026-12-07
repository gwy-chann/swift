import { z } from 'zod';

export const AuditLogSeveritySchema = z.enum(['info', 'warning', 'security_alert']);

export const SecurityEventTypeSchema = z.enum([
  'AUTH_FAILURE',
  'BRUTE_FORCE_LOCKOUT',
  'RBAC_DENIED',
  'ADMIN_ELEVATION',
  'ROLE_CHANGED',
  'DATA_EXPORT_COMPLETED',
  'DATA_EXPORT_DENIED',
  'GENERAL',
]);

export const SecurityAuditLogSchema = z.object({
  id: z.string().uuid(),
  timestamp: z.string(),
  userId: z.string().uuid().nullable().optional(),
  userEmail: z.string().min(1),
  action: z.string().min(1),
  eventType: SecurityEventTypeSchema.optional(),
  targetResource: z.string().nullable().optional(),
  severity: AuditLogSeveritySchema,
  terminalIp: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  entryHash: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const GetAuditLogsFilterSchema = z.object({
  severity: z.union([AuditLogSeveritySchema, z.literal('all')]).optional().default('all'),
  eventType: z.union([SecurityEventTypeSchema, z.literal('all')]).optional().default('all'),
  anomaliesOnly: z.boolean().optional().default(false),
  searchQuery: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  limit: z.number().int().min(1).max(500).optional().default(50),
  offset: z.number().int().min(0).optional().default(0),
});

export const LogSecurityEventInputSchema = z.object({
  action: z.string().trim().min(1, 'Action description cannot be empty'),
  eventType: SecurityEventTypeSchema.optional(),
  targetResource: z.string().optional().nullable(),
  severity: AuditLogSeveritySchema,
  terminalIp: z.string().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
  userEmail: z.string().optional(),
});

export const ExportAuditLogsOptionsSchema = GetAuditLogsFilterSchema.extend({
  format: z.enum(['csv', 'json']).optional().default('csv'),
});
export type ExportAuditLogsOptions = z.infer<typeof ExportAuditLogsOptionsSchema>;
