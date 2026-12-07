import { z } from 'zod';

/**
 * Allowed POS companion scanner broadcast events.
 */
export const SCANNER_EVENT_TYPES = [
  'CLIENT_JOINED',
  'HEARTBEAT',
  'BARCODE_SCANNED',
  'CLIENT_DISCONNECTED',
  'SCAN_VALIDATION_RESULT',
] as const;

export type ScannerEventType = (typeof SCANNER_EVENT_TYPES)[number];

/**
 * Scanner session key format: pos-<terminalId>-<entropy>-<timestamp>
 */
export const scannerSessionKeySchema = z
  .string()
  .trim()
  .min(8, 'Session key is too short')
  .max(128, 'Session key is too long')
  .regex(/^pos-[a-zA-Z0-9_-]+-[a-zA-Z0-9]+-[a-z0-9]+$/, 'Invalid scanner session key format');

/**
 * Request body schema for POST /api/pos/scanner/session
 */
export const createScannerSessionRequestSchema = z.object({
  terminalId: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid terminal ID')
    .optional()
    .default('T1'),
  origin: z.string().trim().url().max(256).optional(),
});

export type CreateScannerSessionRequest = z.infer<typeof createScannerSessionRequestSchema>;

/**
 * Request body schema for POST /api/pos/scanner/event
 */
export const scannerEventBodySchema = z.object({
  sessionKey: scannerSessionKeySchema,
  event: z.enum(SCANNER_EVENT_TYPES),
  token: z.string().trim().min(16).max(1024).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export type ScannerEventBody = z.infer<typeof scannerEventBodySchema>;

/**
 * Query parameter schema for GET /api/pos/scanner/stream
 */
export const scannerStreamQuerySchema = z.object({
  sessionKey: scannerSessionKeySchema,
  token: z.string().trim().min(16).max(1024),
});

export type ScannerStreamQuery = z.infer<typeof scannerStreamQuerySchema>;

/**
 * Path param schema for work order IDs
 */
export const workOrderIdSchema = z
  .string()
  .trim()
  .min(1, 'Work order ID is required')
  .max(128, 'Work order ID is too long')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid work order ID format');

/**
 * Allowed notice values for GET /api/auth/force-logout
 */
export const FORCE_LOGOUT_NOTICES = [
  'inactive',
  'unauthenticated',
  'logged_out',
  'session_expired',
  'pin_challenge_pending',
] as const;

export const forceLogoutNoticeSchema = z.enum(FORCE_LOGOUT_NOTICES);

/**
 * Query validation schema for lib/actions/motomatcher-actions.ts
 */
export const fitmentMatrixQuerySchema = z.object({
  modelId: z.string().trim().min(1).max(128),
  category: z.string().trim().max(128).nullable().optional(),
  search: z.string().trim().max(200).nullable().optional(),
});

/**
 * Standard sanitized API error envelope
 */
export interface SanitizedApiErrorEnvelope {
  success: false;
  code: string;
  error: string;
}
