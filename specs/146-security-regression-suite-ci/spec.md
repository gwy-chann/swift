# Feature Specification: Automated Security Regression Suite, Dependency Audits & CI Secret Scanning

**Feature Branch**: `feat/SIAA-146-security-regression-ci`
**Jira Ticket**: [SIAA-146](https://the-three-devsketeers.atlassian.net/browse/SIAA-146) (Parent Epic: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136))
**Created**: 2026-12-08
**Status**: Ready for Implementation

---

## Use Case (Mike Cohn Format)

**As a** Engineering Lead & Security Reviewer,
**I want to** run an automated security regression test suite, dependency vulnerability audit, and secret scanner on every Pull Request in CI,
**so that** future migrations, API endpoints, or package updates can never re-introduce anonymous database downloads, unauthenticated routes, leaked secrets, or critical CVEs.

---

## Background & Audit Findings

1. Previous hardening stories under Epic **SIAA-136** (`SIAA-137` through `SIAA-145`) established zero-exfiltration RLS policies, least-privilege PostgreSQL roles, fail-fast secret validation, Spring Boot default-deny RBAC, brute-force/CSRF protection, hardened Next.js API routes, Nginx TLS/security headers, export governance, and append-only tamper-evident audit trails.
2. However, there is currently **no `.github/workflows/` CI security pipeline** enforcing these controls automatically on Pull Requests.
3. Without automated regression gates:
   - A future Supabase migration adding a new `public` table without RLS, or introducing `GRANT SELECT TO anon` / `USING (true)` / `WITH CHECK (true)`, could silently re-expose the entire database.
   - A new Spring Boot controller endpoint or relaxed `SecurityConfig` matcher could expose operational/admin APIs without authentication (`401`) or role checks (`403`).
   - Hardcoded secrets (Supabase service keys, JWT secrets, Gemini API keys, DB credentials) or High/Critical npm/Maven/Docker CVEs could be merged undetected.
   - HTTP security headers (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) or Nginx gateway protections could regress without notice.

---

## User Scenarios & Acceptance Criteria (Gherkin)

### User Story 1 — Automated RLS Zero-Exfiltration & API Authorization Regression Gate (Priority: P1)

**Scenario 1: CI fails automatically if any table becomes readable by anon or any protected API allows unauthenticated access**
- **Given** a Pull Request modifies Supabase migrations, Spring `SecurityConfig`, or Next.js API routes,
- **When** the automated security CI workflow runs,
- **Then** the RLS zero-exfiltration suite verifies every public table rejects `anon` queries (`401`/`403` or `0` rows) and enforces role-scoped access across `anon`, `CASHIER`, `MECHANIC`, `INVENTORY_CLERK`, and `ADMIN` contexts, Spring `MockMvc` tests verify `401`/`403`/`200` expectations on all controllers, Actuator, and Swagger endpoints, and any regression fails the build.

### User Story 2 — Automated Secret Scanning, Dependency CVE Audits & Container Scanning (Priority: P1)

**Scenario 2: CI blocks merges containing leaked secrets or critical/high dependency CVEs**
- **Given** a Pull Request introduces a hardcoded API key/password or a dependency with a High/Critical CVE,
- **When** the CI security pipeline executes Gitleaks, `npm audit`, and Maven OWASP Dependency-Check / Trivy checks,
- **Then** the workflow fails with a clear remediation report before merge is permitted.

### User Story 3 — HTTP Security Header & Next.js Route Guard Regression Assertions (Priority: P1)

**Scenario 3: CI verifies HTTP security headers and fail-closed Next.js API route coverage**
- **Given** a Pull Request modifies `next.config.ts`, `lib/security/security-headers.ts`, `gateway/nginx-strangler-gateway.conf`, or `app/api/**/route.ts`,
- **When** the automated security CI workflow runs,
- **Then** the HTTP security header assertion script and regression tests verify all 6 required security headers (and suppressed `X-Powered-By` / `Server` / canary headers) and confirm every Next.js API route enforces authentication or is explicitly allowlisted as a public auth route.

---

## Functional Requirements

- **FR-001 (RLS Zero-Exfiltration Regression Engine & Suite)**:
  - Implement `lib/security/rls-zero-exfiltration.ts` and `lib/security/__tests__/rls-zero-exfiltration-regression.test.ts` that:
    - Scans the entire chronological `supabase/migrations/*.sql` ledger to discover every `public` table created across all migrations and asserts 100% coverage in `TABLE_RLS_MANIFEST` (fails if any new table lacks an RLS manifest entry and `ENABLE ROW LEVEL SECURITY`).
    - Verifies that no migration after the `SIAA-137` hardening baseline (`20261208000000_revoke_anon_enforce_role_scoped_rls.sql`) re-introduces `GRANT ... TO anon`, `GRANT ... TO PUBLIC`, `TO anon`, `TO PUBLIC`, `USING (true)`, `WITH CHECK (true)`, or `DISABLE ROW LEVEL SECURITY`.
    - Evaluates the complete role-permission matrix across all 5 security contexts (`anon`, `cashier`, `mechanic`, `inventory_clerk`, `admin`) against all 16+ public tables and all 12+ RPCs in `RPC_SECURITY_MANIFEST`, asserting `anon` has zero read/write/execute access (`401`/`403` or `0` rows).
    - Supports optional live PostgREST verification when `SUPABASE_TEST_URL` and `SUPABASE_TEST_ANON_KEY` are supplied in CI/staging, asserting HTTP `401`/`403` or `[]` (`0` rows) for every public table and RPC under the `anon` key.
- **FR-002 (Spring Boot MockMvc Security Matrix Regression Suite)**:
  - Implement `swift-backend/src/test/java/com/swift/config/SecurityMatrixRegressionTests.java` covering all 13 Spring controllers (`SecurityAuditController`, `UserAdminController`, `AnalyticsController`, `AuthController`, `StaffAuthController`, `ProductCatalogController`, `ProductPriceCheckController`, `InventoryStockController`, `MotoMatcherController`, `PosCheckoutController`, `PricingRulesController`, `LaborServiceController`, `ShiftAttendanceController`), Actuator endpoints (`/actuator/health`, `/actuator/metrics`, `/actuator/prometheus`, `/actuator/info`), and Swagger/OpenAPI endpoints (`/swagger-ui/index.html`, `/v3/api-docs`).
  - Asserts `401` (unauthenticated), `403` (forbidden role), and authorized pass-through (`200` / non-`401`/`403`) across `anon`, `CASHIER`, `MECHANIC`, `INVENTORY_CLERK`, and `ADMIN` contexts.
  - Introspects Spring's `RequestMappingHandlerMapping` to guarantee every registered `/api/v1/**` handler path is covered by the security matrix (preventing unreviewed endpoints from bypassing CI).
- **FR-003 (HTTP Security Header & Next.js API Route Guard Assertions)**:
  - Implement `lib/security/http-header-assertions.ts`, CLI runner `scripts/verify-security-headers.mjs`, and `lib/security/__tests__/security-ci-regression.test.ts` verifying:
    - All 6 mandatory production HTTP security headers (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) and absence of `X-Powered-By`, `X-Swift-Canary-Stage`, `X-Swift-Fallback` in both Next.js header policy and Nginx gateway config, plus live HTTP probe support (`SECURITY_HEADERS_TARGET_URL`).
    - Exhaustive scan of `app/api/**/route.ts` ensuring every route file enforces authentication/token verification or is explicitly documented in the public auth route allowlist.
- **FR-004 (Gitleaks Secret Scanning Configuration)**:
  - Add `.gitleaks.toml` extending default Gitleaks rules with SWIFT-specific secret detectors (Supabase service-role JWTs, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `GEMINI_API_KEY`, `SCANNER_TOKEN_SECRET`, PostgreSQL connection strings with embedded passwords) and strict minimal allowlists for test/example placeholders only.
- **FR-005 (Maven OWASP Dependency-Check Profile)**:
  - Configure `org.owasp:dependency-check-maven` in an opt-in CI/security Maven profile (`owasp-dependency-check`) in `swift-backend/pom.xml` with `failBuildOnCVSS=7` (High/Critical) and HTML/JSON report generation.
- **FR-006 (GitHub Actions Security CI Workflow)**:
  - Create `.github/workflows/security-regression.yml` running on `pull_request` (targeting `main`), `push` (to `main`), and `workflow_dispatch` with fail-closed jobs:
    1. `gitleaks-secret-scan`
    2. `rls-and-nextjs-security-suite` (runs `npm run test:security`, `npx tsc --noEmit`, `npm run lint`)
    3. `spring-boot-security-matrix` (runs `./mvnw test` security regression suite)
    4. `dependency-and-container-audit` (`npm audit --audit-level=high`, Trivy filesystem + `pom.xml` + `swift-backend/Dockerfile` scan with `severity: HIGH,CRITICAL` and `exit-code: 1`, and optional Maven OWASP Dependency-Check when NVD API key is configured)
    5. `http-security-headers-gate` (runs `node scripts/verify-security-headers.mjs`)
  - Add `"test:security"` script to `package.json`.

---

## Business Invariants & Security Constraints

1. **Fail-Closed CI Gates**: No security job in `.github/workflows/security-regression.yml` may set `continue-on-error: true` on blocking checks (Gitleaks, RLS zero-exfiltration, Spring Security Matrix, `npm audit --audit-level=high`, Trivy `HIGH,CRITICAL`, HTTP headers).
2. **Zero Silent Table Drift**: Every `CREATE TABLE public.<name>` across `supabase/migrations/*.sql` MUST appear in `TABLE_RLS_MANIFEST` and have `ENABLE ROW LEVEL SECURITY`; unmanifested tables fail the build immediately.
3. **Zero Silent Endpoint Drift**: Every Spring Boot `/api/v1/**` controller mapping and Next.js `app/api/**/route.ts` file MUST be covered by the security regression matrix/allowlist.
4. **Actionable Remediation Output**: Every failing check must emit a clear, human-readable remediation summary identifying the exact table, endpoint, header, secret rule, or CVE package.
