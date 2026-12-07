import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * HMAC-SHA256 Signed Short-Lived POS Scanner Pairing Tokens (SIAA-142 / SEC-06)
 *
 * Prevents external attackers from injecting fake barcode scans or opening
 * unauthorized SSE streams merely by knowing or guessing a scanner sessionKey.
 */

export const DEFAULT_SCANNER_TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours (single shift)
export const MAX_SCANNER_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours hard ceiling

const DOMAIN_EXPLICIT = 'swift-scanner-token-v1';
const DOMAIN_DERIVED = 'swift-scanner-token-derived-v1';
const DOMAIN_DEV = 'swift-scanner-token-dev-v1';

export class ScannerTokenConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScannerTokenConfigError';
  }
}

export interface ScannerPairingTokenPayload {
  /** Scanner session key */
  sk: string;
  /** Terminal identifier */
  tid: string;
  /** Issued-at epoch ms */
  iat: number;
  /** Expiration epoch ms */
  exp: number;
}

export interface VerifyScannerTokenResult {
  valid: boolean;
  payload?: ScannerPairingTokenPayload;
  reason?:
    | 'MISSING_TOKEN'
    | 'MALFORMED_TOKEN'
    | 'INVALID_SIGNATURE'
    | 'EXPIRED_TOKEN'
    | 'SESSION_MISMATCH'
    | 'CONFIG_ERROR';
}

function resolveSigningKey(
  env: Record<string, string | undefined> = process.env
): Buffer {
  const explicitSecret = env.SCANNER_TOKEN_SECRET?.trim();
  if (explicitSecret && explicitSecret.length >= 16) {
    return createHash('sha256')
      .update(`${DOMAIN_EXPLICIT}:${explicitSecret}`, 'utf8')
      .digest();
  }

  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceRoleKey && serviceRoleKey.length >= 20) {
    return createHash('sha256')
      .update(`${DOMAIN_DERIVED}:${serviceRoleKey}`, 'utf8')
      .digest();
  }

  if (env.NODE_ENV === 'production') {
    throw new ScannerTokenConfigError(
      'SCANNER_TOKEN_SECRET (or SUPABASE_SERVICE_ROLE_KEY) must be configured in production.'
    );
  }

  return createHash('sha256')
    .update(`${DOMAIN_DEV}:${env.NODE_ENV ?? 'development'}`, 'utf8')
    .digest();
}

function signPayloadSegment(payloadSegment: string, key: Buffer): string {
  return createHmac('sha256', key).update(payloadSegment, 'utf8').digest('base64url');
}

/**
 * Mints an HMAC-SHA256 signed pairing token bound to a specific scanner sessionKey.
 */
export function createScannerPairingToken(params: {
  sessionKey: string;
  terminalId?: string;
  ttlMs?: number;
  now?: number;
  env?: Record<string, string | undefined>;
}): { token: string; payload: ScannerPairingTokenPayload } {
  const now = params.now ?? Date.now();
  const requestedTtl = params.ttlMs ?? DEFAULT_SCANNER_TOKEN_TTL_MS;
  const boundedTtl = Math.max(1000, Math.min(requestedTtl, MAX_SCANNER_TOKEN_TTL_MS));

  const payload: ScannerPairingTokenPayload = {
    sk: params.sessionKey.trim(),
    tid: (params.terminalId ?? 'T1').trim() || 'T1',
    iat: now,
    exp: now + boundedTtl,
  };

  const key = resolveSigningKey(params.env);
  const payloadSegment = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signatureSegment = signPayloadSegment(payloadSegment, key);

  return {
    token: `${payloadSegment}.${signatureSegment}`,
    payload,
  };
}

/**
 * Verifies an HMAC-SHA256 scanner pairing token using constant-time comparison,
 * checking signature integrity, expiration, and exact sessionKey binding.
 */
export function verifyScannerPairingToken(
  token: string | null | undefined,
  expectedSessionKey: string,
  options?: {
    now?: number;
    env?: Record<string, string | undefined>;
  }
): VerifyScannerTokenResult {
  if (!token || typeof token !== 'string' || !token.trim()) {
    return { valid: false, reason: 'MISSING_TOKEN' };
  }

  const trimmed = token.trim();
  const dotIndex = trimmed.indexOf('.');
  if (dotIndex <= 0 || dotIndex !== trimmed.lastIndexOf('.') || dotIndex === trimmed.length - 1) {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }

  const payloadSegment = trimmed.slice(0, dotIndex);
  const providedSigSegment = trimmed.slice(dotIndex + 1);

  let key: Buffer;
  try {
    key = resolveSigningKey(options?.env);
  } catch {
    return { valid: false, reason: 'CONFIG_ERROR' };
  }

  const expectedSigSegment = signPayloadSegment(payloadSegment, key);

  const providedBuf = Buffer.from(providedSigSegment, 'utf8');
  const expectedBuf = Buffer.from(expectedSigSegment, 'utf8');

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  let parsed: unknown;
  try {
    const json = Buffer.from(payloadSegment, 'base64url').toString('utf8');
    parsed = JSON.parse(json);
  } catch {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof (parsed as ScannerPairingTokenPayload).sk !== 'string' ||
    typeof (parsed as ScannerPairingTokenPayload).tid !== 'string' ||
    typeof (parsed as ScannerPairingTokenPayload).iat !== 'number' ||
    typeof (parsed as ScannerPairingTokenPayload).exp !== 'number'
  ) {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }

  const payload = parsed as ScannerPairingTokenPayload;
  const now = options?.now ?? Date.now();

  if (now >= payload.exp) {
    return { valid: false, reason: 'EXPIRED_TOKEN' };
  }

  if (payload.sk !== expectedSessionKey.trim()) {
    return { valid: false, reason: 'SESSION_MISMATCH' };
  }

  return { valid: true, payload };
}

/**
 * Extracts a scanner pairing token from Authorization Bearer header,
 * x-scanner-token header, query string, or parsed request body.
 */
export function extractScannerToken(
  request: Request,
  bodyToken?: string | null
): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const headerToken = request.headers.get('x-scanner-token')?.trim();
  if (headerToken) {
    return headerToken;
  }

  if (bodyToken && typeof bodyToken === 'string' && bodyToken.trim()) {
    return bodyToken.trim();
  }

  try {
    const url = new URL(request.url);
    const queryToken = url.searchParams.get('token')?.trim();
    if (queryToken) {
      return queryToken;
    }
  } catch {
    // Ignore malformed URL in synthetic test requests
  }

  return null;
}
