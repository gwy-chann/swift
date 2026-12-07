/**
 * HTTP Security Header & Next.js API Route Guard Assertions (SIAA-146 / [SEC-10])
 *
 * Verifies:
 * 1. Production Next.js security headers (`buildNextSecurityHeaders`)
 * 2. Nginx Strangler Gateway hardening (`gateway/nginx-strangler-gateway.conf`)
 * 3. Optional live HTTP target header assertions (`SECURITY_HEADERS_TARGET_URL`)
 * 4. Exhaustive authentication/token guard coverage across `app/api/**\/route.ts`
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import {
  GATEWAY_SECURITY_MANIFEST,
  REFERRER_POLICY_VALUE,
  X_CONTENT_TYPE_OPTIONS_VALUE,
  X_FRAME_OPTIONS_VALUE,
} from './security-headers.ts';
import type {
  ApiRouteGuardCheckResult,
  HeaderAssertionReport,
  HeaderViolation,
} from '@/specs/146-security-regression-suite-ci/contracts/security-regression.contract';

export const PUBLIC_API_ROUTE_ALLOWLIST: readonly string[] = [
  'app/api/auth/force-logout/route.ts',
] as const;

const API_AUTH_GUARD_PATTERNS: readonly RegExp[] = [
  /\bgetServerSession\s*\(/,
  /\brequireAuthenticatedAction\s*\(/,
  /\brequireAdminAction\s*\(/,
  /\brequireRoleAction\s*\(/,
  /\bverifyScannerPairingToken\s*\(/,
  /\bhandleAiChatPost\s*\(/,
  /\bhandleScannerSessionPost\s*\(/,
  /\bhandleScannerEventPost\s*\(/,
  /\bhandleScannerStreamGet\s*\(/,
  /\bhandleWorkOrderStatusPatch\s*\(/,
];

function normalizeHeaderMap(headers: Record<string, string | undefined>): Map<string, string> {
  const normalized = new Map<string, string>();
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === 'string') {
      normalized.set(key.toLowerCase(), value.trim());
    }
  }
  return normalized;
}

/**
 * Validates a response header map against SWIFT production HTTP security header standards.
 */
export function assertSecurityHeadersMap(
  headers: Record<string, string | undefined>,
  options: {
    requireHsts?: boolean;
    source?: HeaderAssertionReport['source'];
  } = {}
): HeaderAssertionReport {
  const requireHsts = options.requireHsts ?? true;
  const source = options.source ?? 'nextjs-policy';
  const map = normalizeHeaderMap(headers);
  const violations: HeaderViolation[] = [];

  if (requireHsts) {
    const hsts = map.get('strict-transport-security') ?? null;
    const maxAgeMatch = hsts?.match(/max-age=(\d+)/i);
    const maxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : 0;
    if (!hsts || maxAge < 31_536_000 || !/includeSubDomains/i.test(hsts)) {
      violations.push({
        header: 'Strict-Transport-Security',
        expected: 'max-age>=31536000; includeSubDomains',
        actual: hsts,
        remediation:
          'Configure Strict-Transport-Security with at least max-age=31536000; includeSubDomains in Next.js and Nginx.',
      });
    }
  }

  const csp = map.get('content-security-policy') ?? null;
  if (
    !csp ||
    !csp.includes("default-src 'self'") ||
    !csp.includes("object-src 'none'") ||
    !csp.includes("frame-ancestors 'none'") ||
    csp.includes('unsafe-eval')
  ) {
    violations.push({
      header: 'Content-Security-Policy',
      expected: "default-src 'self'; object-src 'none'; frame-ancestors 'none'; no unsafe-eval",
      actual: csp,
      remediation:
        'Restore strict production Content-Security-Policy without unsafe-eval in lib/security/security-headers.ts and Nginx.',
    });
  }

  const xfo = map.get('x-frame-options') ?? null;
  if (xfo !== X_FRAME_OPTIONS_VALUE) {
    violations.push({
      header: 'X-Frame-Options',
      expected: X_FRAME_OPTIONS_VALUE,
      actual: xfo,
      remediation: 'Emit X-Frame-Options: DENY to prevent clickjacking.',
    });
  }

  const xcto = map.get('x-content-type-options') ?? null;
  if (xcto !== X_CONTENT_TYPE_OPTIONS_VALUE) {
    violations.push({
      header: 'X-Content-Type-Options',
      expected: X_CONTENT_TYPE_OPTIONS_VALUE,
      actual: xcto,
      remediation: 'Emit X-Content-Type-Options: nosniff to prevent MIME sniffing.',
    });
  }

  const rp = map.get('referrer-policy') ?? null;
  if (rp !== REFERRER_POLICY_VALUE) {
    violations.push({
      header: 'Referrer-Policy',
      expected: REFERRER_POLICY_VALUE,
      actual: rp,
      remediation: 'Emit Referrer-Policy: strict-origin-when-cross-origin.',
    });
  }

  const pp = map.get('permissions-policy') ?? null;
  if (!pp || !pp.includes('camera=(self)') || !pp.includes('microphone=()')) {
    violations.push({
      header: 'Permissions-Policy',
      expected: 'camera=(self) and microphone=()',
      actual: pp,
      remediation:
        'Emit Permissions-Policy allowing camera=(self) for POS barcode scanning while denying microphone/geolocation/payment/usb.',
    });
  }

  for (const suppressed of GATEWAY_SECURITY_MANIFEST.suppressedResponseHeaders) {
    const val = map.get(suppressed.toLowerCase());
    if (val) {
      violations.push({
        header: suppressed,
        expected: 'absent (suppressed)',
        actual: val,
        remediation: `Suppress "${suppressed}" via poweredByHeader: false / proxy_hide_header.`,
      });
    }
  }

  return {
    source,
    passed: violations.length === 0,
    checkedHeaders: [
      ...GATEWAY_SECURITY_MANIFEST.requiredSecurityHeaders,
      ...GATEWAY_SECURITY_MANIFEST.suppressedResponseHeaders,
    ],
    violations,
  };
}

/**
 * Validates Nginx gateway configuration directives for security headers, TLS, and header suppression.
 */
export function assertGatewaySecurityConfig(rawNginxConf: string): HeaderAssertionReport {
  const conf = rawNginxConf
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');

  const violations: HeaderViolation[] = [];

  for (const header of GATEWAY_SECURITY_MANIFEST.requiredSecurityHeaders) {
    const regex = new RegExp(`add_header\\s+${header}\\s+"[^"]+"\\s+always;`);
    if (!regex.test(conf)) {
      violations.push({
        header,
        expected: `add_header ${header} "..." always;`,
        actual: null,
        remediation: `Add server-level "add_header ${header} \"...\" always;" in gateway/nginx-strangler-gateway.conf.`,
      });
    }
  }

  if (!/\bserver_tokens\s+off;/.test(conf)) {
    violations.push({
      header: 'Server',
      expected: 'server_tokens off;',
      actual: null,
      remediation: 'Set "server_tokens off;" in gateway/nginx-strangler-gateway.conf.',
    });
  }

  if (!/proxy_hide_header\s+X-Powered-By;/.test(conf)) {
    violations.push({
      header: 'X-Powered-By',
      expected: 'proxy_hide_header X-Powered-By;',
      actual: null,
      remediation: 'Add "proxy_hide_header X-Powered-By;" in gateway/nginx-strangler-gateway.conf.',
    });
  }

  return {
    source: 'nginx-gateway',
    passed: violations.length === 0,
    checkedHeaders: GATEWAY_SECURITY_MANIFEST.requiredSecurityHeaders,
    violations,
  };
}

/**
 * Probes a live HTTP(S) endpoint and validates its security headers.
 */
export async function probeLiveSecurityHeaders(
  targetUrl: string,
  fetchImpl: typeof fetch = fetch
): Promise<HeaderAssertionReport> {
  const response = await fetchImpl(targetUrl, { method: 'GET', redirect: 'manual' });
  const headerObj: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headerObj[key] = value;
  });

  const requireHsts = targetUrl.toLowerCase().startsWith('https://');
  return assertSecurityHeadersMap(headerObj, { requireHsts, source: 'live-http' });
}

function collectRouteFiles(dir: string, repoRoot: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectRouteFiles(fullPath, repoRoot, out);
    } else if (entry === 'route.ts' || entry === 'route.tsx') {
      out.push(path.relative(repoRoot, fullPath).replace(/\\/g, '/'));
    }
  }
}

/**
 * Scans every `app/api/**\/route.ts` handler and verifies it either appears in
 * `PUBLIC_API_ROUTE_ALLOWLIST` or invokes a fail-closed authentication/token guard.
 */
export function auditNextApiRoutes(repoRoot: string): ApiRouteGuardCheckResult[] {
  const apiDir = path.join(repoRoot, 'app', 'api');
  const routeFiles: string[] = [];
  collectRouteFiles(apiDir, repoRoot, routeFiles);
  routeFiles.sort();

  return routeFiles.map((routeFile) => {
    const isPublicAllowlisted = PUBLIC_API_ROUTE_ALLOWLIST.includes(routeFile);
    const source = readFileSync(path.join(repoRoot, routeFile), 'utf8');
    const hasAuthGuard = API_AUTH_GUARD_PATTERNS.some((pattern) => pattern.test(source));
    const passed = isPublicAllowlisted || hasAuthGuard;

    return {
      routeFile,
      isPublicAllowlisted,
      hasAuthGuard,
      passed,
      remediation: passed
        ? undefined
        : `Route "${routeFile}" has no recognized session/token guard and is not in PUBLIC_API_ROUTE_ALLOWLIST. Add getServerSession()/requireRoleAction()/verifyScannerPairingToken() or explicitly review and allowlist if public.`,
    };
  });
}
