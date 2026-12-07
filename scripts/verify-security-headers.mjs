#!/usr/bin/env node
/**
 * CI HTTP Security Headers Verification CLI (SIAA-146 / [SEC-10])
 *
 * Usage:
 *   node --experimental-strip-types scripts/verify-security-headers.mjs
 *   SECURITY_HEADERS_TARGET_URL=https://staging.swift.ph node --experimental-strip-types scripts/verify-security-headers.mjs
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  GATEWAY_SECURITY_MANIFEST,
  buildNextSecurityHeaders,
} from '../lib/security/security-headers.ts';
import {
  assertGatewaySecurityConfig,
  assertSecurityHeadersMap,
  probeLiveSecurityHeaders,
} from '../lib/security/http-header-assertions.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function printReport(report) {
  if (report.passed) {
    console.log(`[PASS] HTTP Security Headers (${report.source}): ${report.checkedHeaders.length} checks passed.`);
    return;
  }

  console.error(`[FAIL] HTTP Security Headers (${report.source}) detected ${report.violations.length} violation(s):`);
  for (const v of report.violations) {
    console.error(`  - Header: ${v.header}`);
    console.error(`    Expected: ${v.expected}`);
    console.error(`    Actual:   ${v.actual ?? '(missing)'}`);
    console.error(`    Fix:      ${v.remediation}`);
  }
}

async function main() {
  let hasFailures = false;

  // 1. Verify Next.js production security header policy
  const nextHeaders = buildNextSecurityHeaders({
    NODE_ENV: 'production',
    NEXT_PUBLIC_SUPABASE_URL: 'https://swift.supabase.co',
  });
  const nextHeaderMap = Object.fromEntries(nextHeaders.map((h) => [h.key, h.value]));
  const nextReport = assertSecurityHeadersMap(nextHeaderMap, {
    requireHsts: true,
    source: 'nextjs-policy',
  });
  printReport(nextReport);
  if (!nextReport.passed) hasFailures = true;

  // 2. Verify Nginx Strangler Gateway configuration
  const nginxPath = path.join(REPO_ROOT, GATEWAY_SECURITY_MANIFEST.nginxConfigPath);
  const nginxConf = readFileSync(nginxPath, 'utf8');
  const nginxReport = assertGatewaySecurityConfig(nginxConf);
  printReport(nginxReport);
  if (!nginxReport.passed) hasFailures = true;

  // 3. Optional live HTTP probe if SECURITY_HEADERS_TARGET_URL is configured
  const targetUrl = process.env.SECURITY_HEADERS_TARGET_URL?.trim();
  if (targetUrl) {
    console.log(`[INFO] Probing live HTTP security headers at ${targetUrl}...`);
    const liveReport = await probeLiveSecurityHeaders(targetUrl);
    printReport(liveReport);
    if (!liveReport.passed) hasFailures = true;
  }

  if (hasFailures) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[ERROR] Security header verification crashed:', err);
  process.exit(1);
});
