import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  GATEWAY_SECURITY_MANIFEST,
  HSTS_HEADER_VALUE,
  REFERRER_POLICY_VALUE,
  X_CONTENT_TYPE_OPTIONS_VALUE,
  X_FRAME_OPTIONS_VALUE,
  buildContentSecurityPolicy,
  buildNextRouteHeaders,
  buildNextSecurityHeaders,
  buildPermissionsPolicy,
} from '../security-headers.ts';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');

function readRepoFile(relPath: string): string {
  const fullPath = join(REPO_ROOT, relPath);
  assert.equal(existsSync(fullPath), true, `Expected file to exist: ${relPath}`);
  return readFileSync(fullPath, 'utf8');
}

function stripNginxComments(conf: string): string {
  return conf
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');
}

function extractLocationBlock(conf: string, locationPath: string): string {
  const escaped = locationPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`location\\s+(?:=\\s+)?${escaped}\\s*\\{([\\s\\S]*?)\\}`, 'm');
  const match = conf.match(regex);
  assert.ok(match, `Expected Nginx location block for "${locationPath}"`);
  return match[1];
}

describe('SIAA-143 ([SEC-07]): Harden Nginx Strangler Gateway & Next.js HTTP Security Headers', () => {
  describe('Section 1: Security Header Policy Builder (lib/security/security-headers.ts)', () => {
    it('builds strict production CSP without unsafe-eval and with upgrade-insecure-requests', () => {
      const csp = buildContentSecurityPolicy({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SUPABASE_URL: 'https://abcxyz.supabase.co',
      });

      assert.match(csp, /default-src 'self'/);
      assert.match(csp, /script-src 'self' 'unsafe-inline'(?! 'unsafe-eval')/);
      assert.doesNotMatch(csp, /unsafe-eval/);
      assert.match(csp, /connect-src 'self' https:\/\/abcxyz\.supabase\.co wss:\/\/abcxyz\.supabase\.co/);
      assert.match(csp, /object-src 'none'/);
      assert.match(csp, /base-uri 'self'/);
      assert.match(csp, /form-action 'self'/);
      assert.match(csp, /frame-ancestors 'none'/);
      assert.match(csp, /upgrade-insecure-requests/);
    });

    it('permits unsafe-eval only in development CSP and derives local ws origin', () => {
      const csp = buildContentSecurityPolicy({
        NODE_ENV: 'development',
        NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54421',
      });

      assert.match(csp, /script-src 'self' 'unsafe-inline' 'unsafe-eval'/);
      assert.match(csp, /connect-src 'self' http:\/\/127\.0\.0\.1:54421 ws:\/\/127\.0\.0\.1:54421/);
      assert.doesNotMatch(csp, /upgrade-insecure-requests/);
    });

    it('builds Permissions-Policy allowing self camera for POS scanner while denying other sensors', () => {
      const policy = buildPermissionsPolicy();
      assert.match(policy, /camera=\(self\)/);
      assert.match(policy, /microphone=\(\)/);
      assert.match(policy, /geolocation=\(\)/);
      assert.match(policy, /payment=\(\)/);
      assert.match(policy, /usb=\(\)/);
      assert.match(policy, /browsing-topics=\(\)/);
    });

    it('emits all 6 required headers in production and omits HSTS in development', () => {
      const prodHeaders = buildNextSecurityHeaders({ NODE_ENV: 'production' });
      const prodMap = new Map(prodHeaders.map((h) => [h.key, h.value]));

      assert.equal(prodMap.get('Strict-Transport-Security'), HSTS_HEADER_VALUE);
      assert.equal(prodMap.get('X-Frame-Options'), X_FRAME_OPTIONS_VALUE);
      assert.equal(prodMap.get('X-Content-Type-Options'), X_CONTENT_TYPE_OPTIONS_VALUE);
      assert.equal(prodMap.get('Referrer-Policy'), REFERRER_POLICY_VALUE);
      assert.ok(prodMap.get('Content-Security-Policy'));
      assert.ok(prodMap.get('Permissions-Policy'));

      const devHeaders = buildNextSecurityHeaders({ NODE_ENV: 'development' });
      const devMap = new Map(devHeaders.map((h) => [h.key, h.value]));
      assert.equal(devMap.has('Strict-Transport-Security'), false);
      assert.equal(devMap.get('X-Frame-Options'), 'DENY');
    });

    it('applies Next.js security headers to /:path* wildcard route', () => {
      const rules = buildNextRouteHeaders({ NODE_ENV: 'production' });
      assert.equal(rules.length, 1);
      assert.equal(rules[0].source, '/:path*');
      assert.equal(rules[0].headers.length, 6);
    });
  });

  describe('Section 2: Next.js Configuration (next.config.ts)', () => {
    const nextConfigSource = readRepoFile('next.config.ts');

    it('disables X-Powered-By header via poweredByHeader: false', () => {
      assert.match(nextConfigSource, /poweredByHeader:\s*false/);
    });

    it('wires async headers() to buildNextRouteHeaders(process.env)', () => {
      assert.match(nextConfigSource, /buildNextRouteHeaders/);
      assert.match(nextConfigSource, /async\s+headers\s*\(\s*\)/);
    });
  });

  describe('Section 3: Nginx Strangler Gateway Hardening (gateway/nginx-strangler-gateway.conf)', () => {
    const rawConf = readRepoFile(GATEWAY_SECURITY_MANIFEST.nginxConfigPath);
    const conf = stripNginxComments(rawConf);

    it('enables server_tokens off and enforces client_max_body_size 5m', () => {
      assert.match(conf, /\bserver_tokens\s+off;/);
      assert.match(conf, /\bclient_max_body_size\s+5m;/);
    });

    it('redirects plaintext HTTP port 80 traffic to HTTPS with 301', () => {
      assert.match(conf, /listen\s+80;/);
      assert.match(conf, /return\s+301\s+https:\/\/\$host\$request_uri;/);
    });

    it('terminates TLS 1.2/1.3 only on port 443 and disables legacy protocols and session tickets', () => {
      assert.match(conf, /listen\s+443\s+ssl;/);
      assert.match(conf, /ssl_protocols\s+TLSv1\.2\s+TLSv1\.3;/);
      assert.doesNotMatch(conf, /\bTLSv1(?:\.0|\.1)?(?![.\d])|\bSSLv[23]\b/);
      assert.match(conf, /ssl_certificate\s+\/etc\/nginx\/certs\/server\.crt;/);
      assert.match(conf, /ssl_certificate_key\s+\/etc\/nginx\/certs\/server\.key;/);
      assert.match(conf, /ssl_session_tickets\s+off;/);
    });

    it('emits all 6 hardened HTTP security headers with always and suppresses version/canary leaks', () => {
      for (const header of GATEWAY_SECURITY_MANIFEST.requiredSecurityHeaders) {
        assert.match(
          conf,
          new RegExp(`add_header\\s+${header}\\s+"[^"]+"\\s+always;`),
          `Expected server-level add_header ${header} ... always;`
        );
      }

      assert.match(conf, /add_header\s+X-Frame-Options\s+"DENY"\s+always;/);
      assert.match(conf, /add_header\s+X-Content-Type-Options\s+"nosniff"\s+always;/);
      assert.match(
        conf,
        /add_header\s+Referrer-Policy\s+"strict-origin-when-cross-origin"\s+always;/
      );
      assert.match(conf, /proxy_hide_header\s+X-Powered-By;/);
      assert.match(conf, /proxy_hide_header\s+Server;/);

      // Must NOT emit internal canary/fallback headers to external clients
      assert.doesNotMatch(conf, /add_header\s+X-Swift-Canary-Stage\b/i);
      assert.doesNotMatch(conf, /add_header\s+X-Swift-Fallback\b/i);
    });

    it('contains zero location-level add_header directives that would wipe server-level security headers', () => {
      const locationMatches = [...conf.matchAll(/location [^\n{]+\{([^}]*)\}/gm)];
      assert.ok(locationMatches.length > 0, 'Expected location blocks in Nginx config');
      for (const match of locationMatches) {
        assert.doesNotMatch(
          match[1],
          /\badd_header\b/,
          `Location block must not declare add_header (breaks Nginx server-level header inheritance): ${match[0].slice(0, 80)}`
        );
      }
    });

    it('restricts /actuator/, /swagger-ui/, and /v3/api-docs strictly to internal CIDRs with deny all', () => {
      for (const loc of GATEWAY_SECURITY_MANIFEST.internalRestrictedLocations) {
        const block = extractLocationBlock(conf, loc);
        for (const cidr of GATEWAY_SECURITY_MANIFEST.internalAllowedCidrs) {
          const escapedCidr = cidr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          assert.match(
            block,
            new RegExp(`allow\\s+${escapedCidr};`),
            `Location ${loc} must allow internal CIDR ${cidr}`
          );
        }
        assert.match(block, /\bdeny\s+all;/, `Location ${loc} must end with deny all;`);
      }
    });

    it('configures HTTP 429 rate limiting with strict and standard limit_req_zone rules', () => {
      assert.match(conf, /limit_req_status\s+429;/);
      assert.match(
        conf,
        /limit_req_zone\s+\$binary_remote_addr\s+zone=swift_strict:10m\s+rate=10r\/m;/
      );
      assert.match(
        conf,
        /limit_req_zone\s+\$binary_remote_addr\s+zone=swift_api_standard:10m\s+rate=30r\/s;/
      );

      for (const strictRoute of GATEWAY_SECURITY_MANIFEST.rateLimitZones.strict.routes) {
        const block = extractLocationBlock(conf, strictRoute);
        assert.match(
          block,
          /limit_req\s+zone=swift_strict\s+burst=5\s+nodelay;/,
          `Strict route ${strictRoute} must enforce swift_strict rate limit`
        );
      }

      for (const stdRoute of GATEWAY_SECURITY_MANIFEST.rateLimitZones.standard.routes) {
        const block = extractLocationBlock(conf, stdRoute);
        assert.match(
          block,
          /limit_req\s+zone=swift_api_standard\s+burst=30\s+nodelay;/,
          `Standard API route ${stdRoute} must enforce swift_api_standard rate limit`
        );
      }
    });
  });

  describe('Section 4: Production Docker Compose TLS Certificate Mount (docker-compose.prod.yml)', () => {
    const prodCompose = readRepoFile(GATEWAY_SECURITY_MANIFEST.prodComposePath);

    it('mounts NGINX_TLS_CERT_DIR read-only to /etc/nginx/certs on strangler-gateway', () => {
      assert.match(
        prodCompose,
        /\$\{NGINX_TLS_CERT_DIR:\?[^}]+\}:\/etc\/nginx\/certs:ro/
      );
    });
  });
});
