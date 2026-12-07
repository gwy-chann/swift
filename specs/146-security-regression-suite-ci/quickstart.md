# Quickstart & Verification Guide: SIAA-146 Security Regression Suite & CI

## 1. Run the Next.js & RLS Security Regression Suite Locally

```bash
npm run test:security
```

This executes all security suites under `lib/security/__tests__/*.test.ts`, including:
- `rls-zero-exfiltration-regression.test.ts` (chronological migration ledger audit + 5-role RLS & RPC matrix)
- `security-ci-regression.test.ts` (HTTP security headers, Next.js API route auth-guard coverage, CI workflow & Gitleaks integrity)
- All prior `SIAA-137` through `SIAA-145` security hardening suites.

## 2. Run HTTP Security Header Assertions CLI

Offline verification (Next.js production header policy + Nginx gateway config):
```bash
node scripts/verify-security-headers.mjs
```

Optional live endpoint verification (against staging or local gateway):
```bash
SECURITY_HEADERS_TARGET_URL=https://staging.swift.ph node scripts/verify-security-headers.mjs
```

## 3. Run Optional Live PostgREST Zero-Exfiltration Probe

```bash
SUPABASE_TEST_URL=https://<project>.supabase.co \
SUPABASE_TEST_ANON_KEY=<anon-key> \
npm run test:security
```

Every `public` table and RPC is probed with the `anon` key and must return `401`/`403` or `0` rows.

## 4. Run Spring Boot MockMvc Security Matrix Suite

```bash
cd swift-backend
./mvnw test -Dtest=SecurityMatrixRegressionTests
```

Or run the entire Spring Boot security regression suite:
```bash
./mvnw test -Dtest="*Security*,*Hardening*,*ProdExposure*,*DatabaseSecurity*,*SecretManagement*,*ExportGovernance*"
```

## 5. Run Dependency Audits & Secret Scanning Locally

```bash
# Node.js High/Critical CVE audit
npm audit --audit-level=high

# Maven OWASP Dependency-Check (High/Critical CVSS >= 7)
cd swift-backend && ./mvnw -Powasp-dependency-check dependency-check:check

# Gitleaks secret scan (requires gitleaks CLI installed)
gitleaks detect --config=.gitleaks.toml --verbose
```
