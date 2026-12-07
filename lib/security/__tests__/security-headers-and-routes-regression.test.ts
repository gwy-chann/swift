import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  GATEWAY_SECURITY_MANIFEST,
  buildNextSecurityHeaders,
} from '../security-headers.ts';
import {
  assertGatewaySecurityConfig,
  assertSecurityHeadersMap,
  auditNextApiRoutes,
  probeLiveSecurityHeaders,
} from '../http-header-assertions.ts';

const REPO_ROOT = process.cwd();

describe('SIAA-146 ([SEC-10]): HTTP Security Headers & Next.js API Route Guard Regression Suite', () => {
  describe('Section 1: Production HTTP Security Header Assertions', () => {
    it('passes all 6 mandatory security headers and suppresses leak headers for Next.js production policy', () => {
      const prodHeaders = buildNextSecurityHeaders({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SUPABASE_URL: 'https://swift.supabase.co',
      });
      const headerMap = Object.fromEntries(prodHeaders.map((h) => [h.key, h.value]));
      const report = assertSecurityHeadersMap(headerMap, {
        requireHsts: true,
        source: 'nextjs-policy',
      });

      assert.equal(report.passed, true, JSON.stringify(report.violations, null, 2));
      assert.deepEqual(report.violations, []);
    });

    it('fails with clear remediation when a security header is missing or X-Powered-By is leaked', () => {
      const degraded = {
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-eval'",
        'X-Frame-Options': 'SAMEORIGIN',
        'X-Powered-By': 'Next.js',
      };

      const report = assertSecurityHeadersMap(degraded, {
        requireHsts: true,
        source: 'live-http',
      });

      assert.equal(report.passed, false);
      const violatedHeaders = new Set(report.violations.map((v) => v.header));
      assert.ok(violatedHeaders.has('Strict-Transport-Security'));
      assert.ok(violatedHeaders.has('Content-Security-Policy'));
      assert.ok(violatedHeaders.has('X-Frame-Options'));
      assert.ok(violatedHeaders.has('X-Content-Type-Options'));
      assert.ok(violatedHeaders.has('Referrer-Policy'));
      assert.ok(violatedHeaders.has('Permissions-Policy'));
      assert.ok(violatedHeaders.has('X-Powered-By'));
    });

    it('verifies Nginx Strangler Gateway config passes all security header and suppression directives', () => {
      const nginxConf = readFileSync(
        path.join(REPO_ROOT, GATEWAY_SECURITY_MANIFEST.nginxConfigPath),
        'utf8'
      );
      const report = assertGatewaySecurityConfig(nginxConf);
      assert.equal(report.passed, true, JSON.stringify(report.violations, null, 2));
    });

    it('probes live HTTP headers via probeLiveSecurityHeaders with mocked fetch', async () => {
      const prodHeaders = buildNextSecurityHeaders({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SUPABASE_URL: 'https://swift.supabase.co',
      });
      const mockFetch = (async () =>
        new Response('ok', {
          status: 200,
          headers: Object.fromEntries(prodHeaders.map((h) => [h.key, h.value])),
        })) as typeof fetch;

      const report = await probeLiveSecurityHeaders('https://swift.ph', mockFetch);
      assert.equal(report.passed, true, JSON.stringify(report.violations, null, 2));
    });
  });

  describe('Section 2: Exhaustive Next.js API Route Guard Inventory', () => {
    it('verifies every app/api/**/route.ts file enforces authentication/token guards or is explicitly allowlisted', () => {
      const results = auditNextApiRoutes(REPO_ROOT);
      assert.ok(results.length >= 7, `Expected at least 7 Next.js API route handlers, found ${results.length}`);

      const failed = results.filter((r) => !r.passed);
      assert.deepEqual(
        failed,
        [],
        `Unauthenticated/unguarded Next.js API route(s) detected:\n${failed
          .map((f) => `- ${f.routeFile}: ${f.remediation}`)
          .join('\n')}`
      );
    });
  });
});
