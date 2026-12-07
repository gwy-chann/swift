/**
 * Next.js Server Action & Dev Origin Configuration Guard (SIAA-142 / SEC-06)
 *
 * Strictly gates wildcard tunnel origins (*.ngrok-free.dev, *.ngrok-free.app,
 * *.trycloudflare.com) to NODE_ENV === 'development' only.
 * In production/staging/test, allowedOrigins are sourced exclusively from the
 * explicit SWIFT_SERVER_ACTION_ALLOWED_ORIGINS environment variable with all
 * wildcard tunnel patterns stripped/rejected.
 */

export const DEV_LOCAL_ORIGINS: readonly string[] = [
  'localhost:3000',
  '127.0.0.1:3000',
] as const;

export const DEV_TUNNEL_ORIGINS: readonly string[] = [
  '*.ngrok-free.dev',
  '*.ngrok-free.app',
  '*.trycloudflare.com',
] as const;

const BANNED_PRODUCTION_ORIGIN_PATTERNS: readonly RegExp[] = [
  /^\*$/,
  /ngrok-free\.dev$/i,
  /ngrok-free\.app$/i,
  /ngrok\.io$/i,
  /trycloudflare\.com$/i,
];

function isBannedProductionOrigin(origin: string): boolean {
  const normalized = origin.trim().toLowerCase();
  if (!normalized) return true;
  return BANNED_PRODUCTION_ORIGIN_PATTERNS.some((pattern) => pattern.test(normalized));
}

function parseExplicitOrigins(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    // Strip protocol and trailing slashes if someone supplied https://example.com/
    let normalizedHost = trimmed.replace(/^https?:\/\//i, '');
    while (normalizedHost.endsWith('/')) {
      normalizedHost = normalizedHost.slice(0, -1);
    }
    if (!normalizedHost || seen.has(normalizedHost)) continue;
    seen.add(normalizedHost);
    result.push(normalizedHost);
  }

  return result;
}

/**
 * Resolves `experimental.serverActions.allowedOrigins` for Next.js.
 *
 * - In `NODE_ENV === 'development'`: includes localhost + dev tunnel origins + any explicit env origins.
 * - In `NODE_ENV !== 'development'` (production, test, etc.): NEVER includes wildcard tunnel origins;
 *   only returns explicit non-tunnel hosts configured in `SWIFT_SERVER_ACTION_ALLOWED_ORIGINS`.
 */
export function resolveServerActionAllowedOrigins(
  env: Record<string, string | undefined> = process.env
): string[] {
  const explicitOrigins = parseExplicitOrigins(env.SWIFT_SERVER_ACTION_ALLOWED_ORIGINS);

  if (env.NODE_ENV === 'development') {
    const combined = new Set<string>([
      ...DEV_LOCAL_ORIGINS,
      ...DEV_TUNNEL_ORIGINS,
      ...explicitOrigins,
    ]);
    return Array.from(combined);
  }

  return explicitOrigins.filter((origin) => !isBannedProductionOrigin(origin));
}

/**
 * Resolves `allowedDevOrigins` for Next.js dev server.
 * Only populated in `NODE_ENV === 'development'`.
 */
export function resolveAllowedDevOrigins(
  env: Record<string, string | undefined> = process.env
): string[] {
  if (env.NODE_ENV !== 'development') {
    return [];
  }
  return resolveServerActionAllowedOrigins(env);
}
