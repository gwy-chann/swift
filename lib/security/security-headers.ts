/**
 * HTTP Security Headers & Nginx Strangler Gateway Hardening Policy (SIAA-143 / [SEC-07])
 *
 * Single source of truth for:
 * - Content-Security-Policy (CSP), HSTS, X-Frame-Options, X-Content-Type-Options,
 *   Referrer-Policy, and Permissions-Policy emitted by Next.js (`next.config.ts`).
 * - Declarative gateway security manifest verified against `gateway/nginx-strangler-gateway.conf`
 *   and `docker-compose.prod.yml`.
 */

export interface NextHttpHeader {
  key: string;
  value: string;
}

export interface NextRouteHeaderRule {
  source: string;
  headers: NextHttpHeader[];
}

export interface NginxRateLimitZoneContract {
  name: 'swift_strict' | 'swift_api_standard';
  rate: string;
  burst: number;
  routes: readonly string[];
}

export interface GatewaySecurityManifest {
  nginxConfigPath: string;
  prodComposePath: string;
  tlsProtocols: readonly string[];
  maxBodySize: string;
  rateLimitStatus: 429;
  internalAllowedCidrs: readonly string[];
  internalRestrictedLocations: readonly string[];
  rateLimitZones: {
    strict: NginxRateLimitZoneContract;
    standard: NginxRateLimitZoneContract;
  };
  requiredSecurityHeaders: readonly string[];
  suppressedResponseHeaders: readonly string[];
}

export const HSTS_HEADER_VALUE = 'max-age=31536000; includeSubDomains';
export const X_FRAME_OPTIONS_VALUE = 'DENY';
export const X_CONTENT_TYPE_OPTIONS_VALUE = 'nosniff';
export const REFERRER_POLICY_VALUE = 'strict-origin-when-cross-origin';

export const GATEWAY_SECURITY_MANIFEST: GatewaySecurityManifest = {
  nginxConfigPath: 'gateway/nginx-strangler-gateway.conf',
  prodComposePath: 'docker-compose.prod.yml',
  tlsProtocols: ['TLSv1.2', 'TLSv1.3'],
  maxBodySize: '5m',
  rateLimitStatus: 429,
  // eslint-disable-next-line sonarjs/no-hardcoded-ip -- RFC 1918 Docker internal CIDR required by SIAA-143
  internalAllowedCidrs: ['127.0.0.1', '::1', '172.16.0.0/12'],
  internalRestrictedLocations: ['/actuator/', '/swagger-ui/', '/v3/api-docs'],
  rateLimitZones: {
    strict: {
      name: 'swift_strict',
      rate: '10r/m',
      burst: 5,
      routes: ['/api/v1/auth', '/api/v1/staff/kiosk-auth', '/api/v1/analytics/'],
    },
    standard: {
      name: 'swift_api_standard',
      rate: '30r/s',
      burst: 30,
      routes: [
        '/api/v1/motomatcher/',
        '/api/v1/admin/products',
        '/api/v1/inventory/',
        '/api/v1/pricing/rules',
        '/api/v1/services/labor',
        '/api/v1/admin/users',
        '/api/v1/admin/audit',
        '/api/v1/shifts/',
        '/api/v1/staff/',
        '/api/v1/pos/',
      ],
    },
  },
  requiredSecurityHeaders: [
    'Strict-Transport-Security',
    'Content-Security-Policy',
    'X-Frame-Options',
    'X-Content-Type-Options',
    'Referrer-Policy',
    'Permissions-Policy',
  ],
  suppressedResponseHeaders: [
    'X-Swift-Canary-Stage',
    'X-Swift-Fallback',
    'X-Powered-By',
  ],
} as const;

/**
 * Derives HTTP + WebSocket origins from NEXT_PUBLIC_SUPABASE_URL for CSP `connect-src`.
 */
function resolveSupabaseConnectSources(rawUrl: string | undefined): string[] {
  if (!rawUrl || !rawUrl.trim()) {
    return ['https://*.supabase.co', 'wss://*.supabase.co'];
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return ['https://*.supabase.co', 'wss://*.supabase.co'];
    }
    const httpOrigin = parsed.origin;
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsOrigin = `${wsProtocol}//${parsed.host}`;
    return [httpOrigin, wsOrigin];
  } catch {
    return ['https://*.supabase.co', 'wss://*.supabase.co'];
  }
}

/**
 * Builds the canonical Permissions-Policy header.
 * Allows `camera=(self)` for the POS mobile companion barcode scanner (`html5-qrcode`)
 * while explicitly denying microphone, geolocation, payment, USB, sensors, and FLoC/Topics.
 */
export function buildPermissionsPolicy(): string {
  return [
    'camera=(self)',
    'microphone=()',
    'geolocation=()',
    'payment=()',
    'usb=()',
    'magnetometer=()',
    'gyroscope=()',
    'accelerometer=()',
    'browsing-topics=()',
  ].join(', ');
}

/**
 * Builds the Content-Security-Policy header value.
 * - Production omits `'unsafe-eval'` and enables `upgrade-insecure-requests`.
 * - Development permits `'unsafe-eval'` strictly for Next.js React Fast Refresh / Turbopack.
 */
export function buildContentSecurityPolicy(
  env: Record<string, string | undefined> = process.env
): string {
  const isProduction = env.NODE_ENV === 'production';
  const connectSources = Array.from(
    new Set(["'self'", ...resolveSupabaseConnectSources(env.NEXT_PUBLIC_SUPABASE_URL)])
  );

  const scriptSrc = isProduction
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  const directives = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(' ')}`,
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (isProduction) {
    directives.push('upgrade-insecure-requests');
  }

  return directives.join('; ');
}

/**
 * Returns the full set of HTTP security headers for Next.js responses.
 * Emits `Strict-Transport-Security` in production so local HTTP dev is never pinned to HTTPS.
 */
export function buildNextSecurityHeaders(
  env: Record<string, string | undefined> = process.env
): NextHttpHeader[] {
  const headers: NextHttpHeader[] = [
    {
      key: 'Content-Security-Policy',
      value: buildContentSecurityPolicy(env),
    },
    {
      key: 'X-Frame-Options',
      value: X_FRAME_OPTIONS_VALUE,
    },
    {
      key: 'X-Content-Type-Options',
      value: X_CONTENT_TYPE_OPTIONS_VALUE,
    },
    {
      key: 'Referrer-Policy',
      value: REFERRER_POLICY_VALUE,
    },
    {
      key: 'Permissions-Policy',
      value: buildPermissionsPolicy(),
    },
  ];

  if (env.NODE_ENV === 'production') {
    headers.unshift({
      key: 'Strict-Transport-Security',
      value: HSTS_HEADER_VALUE,
    });
  }

  return headers;
}

/**
 * Returns Next.js `headers()` route rules applying security headers to every route (`/:path*`).
 */
export function buildNextRouteHeaders(
  env: Record<string, string | undefined> = process.env
): NextRouteHeaderRule[] {
  return [
    {
      source: '/:path*',
      headers: buildNextSecurityHeaders(env),
    },
  ];
}
