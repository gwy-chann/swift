# Implementation Tasks: Automated Security Regression Suite, Dependency Audits & CI Secret Scanning (SIAA-146)

**Branch**: `feat/SIAA-146-security-regression-ci`
**Spec**: `specs/146-security-regression-suite-ci/spec.md`
**Plan**: `specs/146-security-regression-suite-ci/plan.md`

---

## Phase 1: SpecKit Artifacts (Atomic Commit Unit 1)
- [x] T001 Create `specs/146-security-regression-suite-ci/spec.md` and `research.md`
- [x] T002 Create `specs/146-security-regression-suite-ci/checklists/requirements.md`, `data-model.md`, `contracts/security-regression.contract.ts`, `plan.md`, `quickstart.md`, and `tasks.md`

## Phase 2: Tooling & Security Configuration (Atomic Commit Unit 2)
- [ ] T003 Add `.gitleaks.toml` with custom SWIFT secret detectors and strictly scoped test-fixture allowlists
- [ ] T004 Add `owasp-dependency-check` Maven profile (`failBuildOnCVSS=7`) to `swift-backend/pom.xml`
- [ ] T005 Add `"test:security"` script to `package.json`

## Phase 3: RLS Zero-Exfiltration & HTTP Header Regression Engines + Tests (Atomic Commit Unit 3)
- [ ] T006 Implement `lib/security/rls-zero-exfiltration.ts` (chronological migration ledger scanner, 5-context table & RPC role matrix evaluator, and optional live PostgREST probe)
- [ ] T007 Implement `lib/security/__tests__/rls-zero-exfiltration-regression.test.ts` verifying all 16+ public tables, 12+ RPCs, negative regression detection, and live probe evaluator
- [ ] T008 Implement `lib/security/http-header-assertions.ts` and CLI script `scripts/verify-security-headers.mjs`
- [ ] T009 Implement `lib/security/__tests__/security-ci-regression.test.ts` verifying HTTP security headers, exhaustive `app/api/**/route.ts` auth guards, `.gitleaks.toml`, and `.github/workflows/security-regression.yml` integrity

## Phase 4: Spring Boot MockMvc Security Matrix Regression Suite (Atomic Commit Unit 4)
- [ ] T010 Implement `swift-backend/src/test/java/com/swift/config/SecurityMatrixRegressionTests.java` covering all 13 controllers, Actuator, and Swagger across `anon`, `CASHIER`, `MECHANIC`, `INVENTORY_CLERK`, and `ADMIN`, plus `RequestMappingHandlerMapping` endpoint coverage guard

## Phase 5: GitHub Actions Security CI Pipeline (Atomic Commit Unit 5)
- [ ] T011 Create `.github/workflows/security-regression.yml` with fail-closed jobs for Gitleaks, RLS & Next.js security suite, Spring Boot MockMvc security matrix, `npm audit --audit-level=high`, Trivy FS + Docker container scan (`HIGH,CRITICAL`), Maven OWASP Dependency-Check, and HTTP security header assertions

## Phase 6: Verification, Convergence & Sync (Atomic Commit Unit 6)
- [ ] T012 Run `npm run test:security`, `node scripts/verify-security-headers.mjs`, `npx tsc --noEmit`, `npm run lint`, and `swift-backend\mvnw.cmd test` security regression suite
- [ ] T013 Run `graphify . --update` to sync knowledge graph
- [ ] T014 Mark all tasks complete in `specs/146-security-regression-suite-ci/tasks.md` and open Pull Request via `gh pr create`
