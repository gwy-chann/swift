# Requirements Quality Checklist: Automated Security Regression Suite, Dependency Audits & CI Secret Scanning (SIAA-146)

**Feature**: `146-security-regression-suite-ci`
**Jira**: [SIAA-146](https://the-three-devsketeers.atlassian.net/browse/SIAA-146)
**Status**: Verified

---

## 1. Completeness & Traceability
- [x] Every acceptance criterion from Jira `SIAA-146` (Scenario 1 & Scenario 2) is mapped to concrete functional requirements (`FR-001` through `FR-006`).
- [x] All 5 security role contexts (`anon`, `CASHIER`, `MECHANIC`, `INVENTORY_CLERK`, `ADMIN`) are explicitly covered in both the RLS zero-exfiltration matrix and the Spring Boot MockMvc security matrix.
- [x] All 16 public Supabase tables and 12 RPCs in `TABLE_RLS_MANIFEST` / `RPC_SECURITY_MANIFEST` are verified, PLUS dynamic discovery of any future `CREATE TABLE public.<name>` in `supabase/migrations/*.sql`.
- [x] All 13 Spring Boot controllers, Actuator endpoints, and Swagger/OpenAPI endpoints are included in `SecurityMatrixRegressionTests`.
- [x] All CI security gates specified in `SIAA-146` are present: Gitleaks secret scanning, `npm audit --audit-level=high`, Maven OWASP Dependency-Check, Trivy filesystem & container scan, RLS zero-exfiltration suite, Spring MockMvc security matrix, and HTTP security header assertions.

## 2. Fail-Closed Security Invariants
- [x] No CI security gate uses `continue-on-error: true` on blocking checks.
- [x] Every failing check outputs a clear remediation message identifying the exact violating table, route, header, secret rule, or CVE.
- [x] `.gitleaks.toml` avoids broad global ignores and restricts allowlists strictly to documented test/placeholder patterns.
- [x] Live PostgREST probe (`SUPABASE_TEST_URL` + `SUPABASE_TEST_ANON_KEY`) and live HTTP header probe (`SECURITY_HEADERS_TARGET_URL`) degrade safely when env vars are unset while deterministic offline static/unit gates ALWAYS run.

## 3. Architecture & Maintainability
- [x] Zero UI/styling changes required (backend/security/CI scope); no hardcoded colors or design token violations introduced.
- [x] Maven OWASP Dependency-Check is isolated in a dedicated Maven profile (`owasp-dependency-check`) so default local `mvnw test` stays fast and offline-capable.
- [x] All new TypeScript modules pass `npx tsc --noEmit`, `npm run lint`, and `npm run test:security`.
- [x] All new Java tests pass `./mvnw test` without breaking any existing test suites.
