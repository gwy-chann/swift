# Feature Specification: Eliminate Hardcoded Credentials, Weak Default Secrets & Enforce Fail-Fast Secret Management

**Feature Branch**: `feat/SIAA-139-fail-fast-secret-management`
**Jira Ticket**: [SIAA-139](https://the-three-devsketeers.atlassian.net/browse/SIAA-139) (`[SEC-03]`)
**Parent Epic**: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136) — *Application, Database & Infrastructure Security Hardening (Zero-Exfiltration Defense-in-Depth)*
**Status**: In Progress
**Date**: 2026-12-08

---

## 1. User Story (Mike Cohn Format)

**As a** System Administrator & DevSecOps Engineer,
**I want to** eliminate all hardcoded fallback credentials and weak default secrets from configuration files and enforce fail-fast startup validation,
**so that** attackers cannot gain admin elevation or database access using known default passwords (`admin123`, `8888`, `postgres`) or accidentally leaked environment keys.

---

## 2. Background & Audit Findings

A security audit of the SWIFT monorepo (Next.js 16 App Router + Spring Boot 3.3 Modular Monolith + Docker Compose) identified the following credential-hardening gaps:

1. **Hardcoded Fallback Passwords in Spring Boot (`swift-backend/src/main/resources/application.yml`)**:
   - `spring.datasource.username: ${DATABASE_USER:postgres}`
   - `spring.datasource.password: ${DATABASE_PASSWORD:postgres}`
   - `swift.auth.admin-elevation-password: ${ADMIN_ELEVATION_PASSWORD:admin123}`
   - `swift.auth.admin-elevation-pin: ${ADMIN_ELEVATION_PIN:8888}`
2. **Hardcoded Fallback Credentials in Spring Boot Java Code (`StaffAuthService.java`)**:
   - `@Value("${swift.auth.admin-elevation-password:admin123}")` and `@Value("${swift.auth.admin-elevation-pin:8888}")` duplicate weak defaults in source code.
   - `verifyAdminElevation()` unconditionally accepts `"admin123"`, `"admin"`, `"8888"`, and `"1234"` regardless of active Spring profile.
3. **Hardcoded Database Default in `docker-compose.yml`**:
   - `DATABASE_USER=${DATABASE_USER:-postgres}` and `DATABASE_PASSWORD=${DATABASE_PASSWORD:-postgres}` allow production containers to start with default Postgres credentials.
4. **Missing Fail-Fast Startup Secret Validation**:
   - `swift-backend` boots without validating that required secrets are present, meet minimum length/entropy requirements, and do not match banned defaults in non-local (`prod`, `staging`, default) profiles.
5. **Unprotected Server-Only Next.js Modules**:
   - `lib/supabase/server.ts` (which accesses `SUPABASE_SERVICE_ROLE_KEY`) and `lib/prisma.ts` (which accesses `DATABASE_URL`) lack `import 'server-only'` compile-time guards, allowing accidental Client Component imports to bundle privileged server code or leak references.
   - `createAdminClient()` falls back to `'mock-service-key'` even when `NODE_ENV === 'production'`.
   - `verifyAdminElevationAction()` in `lib/staff/actions.ts` and `MASTER_ADMIN_PIN` in `lib/terminal/actions.ts` accept hardcoded `'admin123'` / `'8888'` even in production.
6. **Git History & `.gitignore` Hygiene**:
   - `.gitignore` excludes `.env*` (with `!.env.test`) and `*.pem`, but does not explicitly exclude `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `*.dump`, `*.bak`, `*.sql.gz`, or local Spring secret override files, nor does it provide a sanitized `.env.example` template.

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1: Application refuses to boot in production when required secrets are missing or weak
- **Given** `swift-backend` is started with `SPRING_PROFILES_ACTIVE=prod` (or any non-`local`, non-`test` profile) and `DATABASE_PASSWORD`, `ADMIN_ELEVATION_PASSWORD`, or `ADMIN_ELEVATION_PIN` is unset, blank, below minimum length/entropy, or matches a banned default (`postgres`, `admin123`, `8888`, `admin`, `1234`, `password`, etc.),
- **When** the Spring Boot application initializes,
- **Then** startup fails immediately with a clear configuration error listing the offending property/variable names and violation reasons **without printing any secret values to logs or exception messages**.

### Scenario 2: Privileged Supabase service-role key and Prisma client are strictly server-only
- **Given** the Next.js production bundle is built,
- **When** static assets in `.next/static` are scanned for `SUPABASE_SERVICE_ROLE_KEY` or database credentials (`DATABASE_URL`, `postgresql://`),
- **Then** zero server-side secrets appear in client-side bundles, and `import 'server-only'` guards protect both `lib/supabase/server.ts` and `lib/prisma.ts` so any Client Component import fails at build time.

### Scenario 3: Local development and automated test suites continue working seamlessly
- **Given** a developer runs `swift-backend` with `SPRING_PROFILES_ACTIVE=local` (using `application-local.yml`) or runs JUnit tests with `SPRING_PROFILES_ACTIVE=test` (using `application-test.yml`), or runs `npm test` (using `.env.test`),
- **When** the application or test suite starts,
- **Then** local-only defaults are loaded exclusively from `application-local.yml` / `application-test.yml` / `.env.test` and all existing unit and integration tests pass with zero regressions.

### Scenario 4: Git history and `.gitignore` prevent credential and dump commits
- **Given** the repository `.gitignore` and commit history are audited,
- **When** checked for real `.env` files, private keys, or database dumps,
- **Then** zero production `.env` files, private keys, or DB dumps exist in git history, `.gitignore` blocks all sensitive file patterns, and `.env.example` documents required environment variables with safe placeholder values only.

---

## 4. Functional Requirements

- **FR-01**: Remove all hardcoded fallback passwords/PINs (`postgres`, `admin123`, `8888`) from `swift-backend/src/main/resources/application.yml`.
- **FR-02**: Create `swift-backend/src/main/resources/application-local.yml` containing local-development-only defaults (loaded strictly when `SPRING_PROFILES_ACTIVE=local`).
- **FR-03**: Remove `:-postgres` defaults from `docker-compose.yml` and enforce required environment variable syntax (`${DATABASE_PASSWORD:?...}`, `${DATABASE_USER:?...}`, `${ADMIN_ELEVATION_PASSWORD:?...}`, `${ADMIN_ELEVATION_PIN:?...}`).
- **FR-04**: Add a sanitized `.env.example` at the repository root documenting all required Next.js, Supabase, and Spring Boot environment variables with non-secret placeholder values.
- **FR-05**: Implement a Spring Boot `EnvironmentPostProcessor` (`SecretManagementEnvironmentPostProcessor`, registered via `META-INF/spring.factories`) AND a Spring `@Component` `@PostConstruct` backup guard (`StartupSecretValidator`) that validate required secrets in all non-`local`, non-`test` profiles:
  - Reject missing/blank `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD`, `ADMIN_ELEVATION_PASSWORD`, `ADMIN_ELEVATION_PIN`.
  - Reject banned defaults (case-insensitive: `postgres`, `admin123`, `8888`, `admin`, `1234`, `password`, `root`, `secret`, `changeme`, `default`, `0000`, `1111`, `9999`).
  - Enforce minimum length (`>= 12` chars for `DATABASE_PASSWORD` and `ADMIN_ELEVATION_PASSWORD`; `>= 6` chars for `ADMIN_ELEVATION_PIN`) and basic entropy (at least 2 character classes for passwords, not all identical characters for PIN).
  - Never include secret values in exception messages or log output.
- **FR-06**: Remove hardcoded `@Value` defaults and unconditional `"admin123"`/`"admin"`/`"8888"`/`"1234"` acceptance from `StaffAuthService.java`, restricting demo aliases strictly to `local`/`test` profiles and using constant-time credential comparison (`MessageDigest.isEqual`).
- **FR-07**: Add `server-only` package dependency to `package.json` and add `import 'server-only';` as the first import in both `lib/supabase/server.ts` and `lib/prisma.ts`.
- **FR-08**: Add fail-fast production secret validation in `lib/security/secret-guard.ts` and enforce it in `lib/supabase/server.ts` (`createAdminClient()`), `lib/staff/actions.ts` (`verifyAdminElevationAction()`), and `lib/terminal/actions.ts` (`MASTER_ADMIN_PIN`) when `NODE_ENV === 'production'`.
- **FR-09**: Harden `.gitignore` to block private keys (`*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`), DB dumps (`*.dump`, `*.bak`, `*.sql.gz`, `dump.sql`), and local secret overrides while allowing `!.env.example` and `!.env.test`.
- **FR-10**: Add comprehensive automated test suites:
  - Spring Boot JUnit 5 tests (`SecretManagementValidatorTests.java`) verifying fail-fast behavior in `prod` (missing, weak, banned defaults, no secret value leaked in error message) and pass behavior with strong secrets or `local`/`test` profiles.
  - Node.js TypeScript security tests (`lib/security/__tests__/secret-management-hardening.test.ts`) verifying `application.yml`, `docker-compose.yml`, `.gitignore`, `.env.example`, `server-only` guards, production secret validator, and `.next/static` bundle scanning helper.

---

## 5. Non-Functional Requirements & Invariants

- **NFR-01 (Zero Secret Leakage)**: Validation errors MUST NEVER echo, truncate-preview, or log raw secret values. Only environment variable/property names and violated rule descriptions may appear.
- **NFR-02 (Fail-Closed Default)**: If `SPRING_PROFILES_ACTIVE` is unset (Spring default profile), secret validation MUST treat it as non-local and enforce strict production rules.
- **NFR-03 (Zero Regressions)**: All existing Next.js (`npm test`), TypeScript (`npx tsc --noEmit`), ESLint (`npm run lint`), Next.js production build (`npm run build`), and Spring Boot (`mvn test`) suites MUST pass.
- **NFR-04 (Constant-Time Comparison)**: Credential equality checks in both Java (`MessageDigest.isEqual`) and TypeScript (`crypto.timingSafeEqual`) MUST avoid timing side-channels.
