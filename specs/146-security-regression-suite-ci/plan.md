# Implementation Plan: Automated Security Regression Suite, Dependency Audits & CI Secret Scanning (SIAA-146)

## 1. Architecture & Boundary Mapping

| Layer | Files | Responsibility |
| :--- | :--- | :--- |
| **RLS Zero-Exfiltration Engine & Suite** | `lib/security/rls-zero-exfiltration.ts`, `lib/security/__tests__/rls-zero-exfiltration-regression.test.ts` | Chronological migration ledger scanner (discovers all `public` tables, blocks post-hardening `GRANT ... TO anon/PUBLIC`, `USING (true)`, `WITH CHECK (true)`, `DISABLE ROW LEVEL SECURITY`); 5-context (`anon`, `cashier`, `mechanic`, `inventory_clerk`, `admin`) table + RPC role matrix evaluator; optional live PostgREST zero-exfiltration probe |
| **HTTP Headers & Next.js Route Guard Suite** | `lib/security/http-header-assertions.ts`, `scripts/verify-security-headers.mjs`, `lib/security/__tests__/security-ci-regression.test.ts` | Production Next.js & Nginx HTTP security header assertions + live HTTP probe CLI; exhaustive `app/api/**/route.ts` auth-guard coverage check; `.github/workflows/security-regression.yml` and `.gitleaks.toml` tamper-resistance assertions |
| **Spring Boot Security Matrix Suite** | `swift-backend/src/test/java/com/swift/config/SecurityMatrixRegressionTests.java` | Full MockMvc 401/403/200 authorization matrix across all 13 controllers, Actuator, and Swagger/OpenAPI for `anon`, `CASHIER`, `MECHANIC`, `INVENTORY_CLERK`, and `ADMIN`; `RequestMappingHandlerMapping` introspection guard preventing unreviewed `/api/v1/**` routes |
| **Secret Scanning & Dependency Audits** | `.gitleaks.toml`, `swift-backend/pom.xml`, `package.json` | Gitleaks custom SWIFT secret rules + scoped allowlist; Maven `owasp-dependency-check` profile (`failBuildOnCVSS=7`); `npm run test:security` script |
| **GitHub Actions Security CI Pipeline** | `.github/workflows/security-regression.yml` | Automated PR & `main` workflow executing Gitleaks, RLS/Next.js security suite, Spring Boot MockMvc security matrix, `npm audit --audit-level=high`, Trivy FS + Docker image (`HIGH,CRITICAL`), Maven OWASP Dependency-Check, and HTTP security header assertions |

## 2. Test Plan (TDD)
1. **RLS Zero-Exfiltration Suite** (`lib/security/__tests__/rls-zero-exfiltration-regression.test.ts`):
   - Discovers all `public` tables across `supabase/migrations/*.sql` and asserts 100% alignment with `TABLE_RLS_MANIFEST`.
   - Verifies negative regression detection: synthetic migration strings containing `GRANT SELECT ON public.products TO anon`, `USING (true)`, `WITH CHECK (true)`, `TO anon`, or `DISABLE ROW LEVEL SECURITY` are deterministically caught with actionable remediation messages.
   - Evaluates every `(table, role)` and `(rpc, role)` across all 5 contexts (`anon`, `cashier`, `mechanic`, `inventory_clerk`, `admin`), asserting zero `anon` read/write/execute access.
   - Verifies live PostgREST probe helper logic with mocked fetch responses (`401`, `403`, `200 []` pass; `200 [{...}]` fails with remediation).
2. **HTTP Headers, API Routes & CI Config Suite** (`lib/security/__tests__/security-ci-regression.test.ts`):
   - Validates `assertSecurityHeadersMap` and `assertGatewaySecurityConfig` against production Next.js headers and `gateway/nginx-strangler-gateway.conf`, plus negative test cases when a header is missing or `X-Powered-By` is leaked.
   - Scans every `app/api/**/route.ts` file and asserts fail-closed session/token authentication (or explicit public auth allowlist).
   - Validates `.github/workflows/security-regression.yml` and `.gitleaks.toml` enforce fail-closed gates (no `continue-on-error: true`, `--audit-level=high`, Trivy `HIGH,CRITICAL`, Gitleaks enabled).
3. **Spring Boot MockMvc Security Matrix Suite** (`SecurityMatrixRegressionTests.java`):
   - Runs via `.\mvnw.cmd test -Dtest=SecurityMatrixRegressionTests` and full security test filter.
   - Covers all 13 controllers + Actuator + Swagger across all 5 roles (`anon`, `cashier`, `mechanic`, `inventory_clerk`, `admin`).
   - Verifies `RequestMappingHandlerMapping` has zero uncovered `/api/v1/**` controller prefixes.
4. **Full Verification**:
   - `npm run test:security`
   - `node scripts/verify-security-headers.mjs`
   - `npx tsc --noEmit`
   - `npm run lint`
   - `swift-backend\mvnw.cmd test -Dtest="*Security*,*Hardening*,*ProdExposure*,*DatabaseSecurity*,*SecretManagement*,*ExportGovernance*"`
