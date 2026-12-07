# Technical Research & Audit Report: Fail-Fast Secret Management (`SIAA-139`)

**Date**: 2026-12-08
**Scope**: Next.js 16 App Router (`app/`, `lib/`), Spring Boot 3.3.4 (`swift-backend/`), Docker Compose (`docker-compose.yml`), Git History & `.gitignore`.

---

## 1. Stack Constraints & Architecture Decisions

### 1.1 Spring Boot 3.3.4 Fail-Fast Startup Validation
- **Decision**: Implement **both** an `EnvironmentPostProcessor` (`com.swift.config.SecretManagementEnvironmentPostProcessor`, registered via `src/main/resources/META-INF/spring.factories`) **and** a Spring `@Component` (`com.swift.config.StartupSecretValidator` with `@PostConstruct`).
- **Rationale**:
  - `EnvironmentPostProcessor` executes **before** the `ApplicationContext`, `DataSource` (HikariCP), and JPA `EntityManagerFactory` initialize. This guarantees that a production instance with missing/weak `DATABASE_PASSWORD` fails immediately with a clear `SecretValidationException` instead of attempting a Postgres connection or hanging on HikariCP timeout.
  - `@PostConstruct` on `StartupSecretValidator` provides defense-in-depth when `@SpringBootTest` contexts override properties via `@TestPropertySource` or `TestPropertyValues` after `EnvironmentPostProcessor` execution, and enables direct Spring-bean-level verification.
  - Shared pure validation logic lives in `com.swift.config.SecretPolicyValidator` so both hooks enforce identical rules without duplication.
- **Profile Gate**:
  - Exempt profiles (exact match, case-insensitive): `local`, `test`.
  - Strict enforcement applies when active profiles are empty (default profile) OR when ANY active profile is neither `local` nor `test` (e.g., `prod`, `staging`, `production`) — and specifically if `prod` is active alongside anything else, strict mode ALWAYS wins (fail-closed).

### 1.2 Next.js 16 `server-only` Enforcement & Node Test Runner Compatibility
- **Decision**: Add `server-only` to `package.json` `dependencies` and place `import 'server-only';` at the top of `lib/supabase/server.ts` and `lib/prisma.ts`.
- **Critical Finding**:
  - The `server-only` npm package uses conditional exports:
    ```json
    "exports": {
      ".": {
        "react-server": "./empty.js",
        "default": "./index.js"
      }
    }
    ```
  - Next.js Server Components, Server Actions, and Route Handlers automatically resolve with the `react-server` export condition (`empty.js`), while Client Components (`"use client"`) resolve `default` (`index.js`), which throws a build-time error.
  - Because `package.json` runs unit tests directly via Node.js (`node --env-file=.env.test --experimental-strip-types --test ...`), Node must be passed `--conditions=react-server` in `package.json`'s `"test"` script so server-side unit tests import `lib/supabase/server.ts` and `lib/prisma.ts` cleanly, while a dedicated test verifies that importing `server-only` without `--conditions=react-server` throws the expected Client Component guard error.
- **Client Component Import Audit**:
  - `git grep` across `app/`, `components/`, and `lib/` confirmed zero `"use client"` modules currently import `lib/supabase/server.ts` or `lib/prisma.ts`. Adding `import 'server-only';` will immediately lock this boundary at build time.

### 1.3 Production Secret Guard for Next.js Server Actions
- **Decision**: Introduce `lib/security/secret-guard.ts` (protected by `import 'server-only'`) with reusable helpers:
  - `validateSecretStrength(name, value, options)` — checks non-blank, banned defaults, minimum length, character diversity; throws `SecretConfigurationError` without leaking the value.
  - `isBannedDefaultSecret(value)` — case-insensitive match against banned defaults (`postgres`, `admin123`, `8888`, `admin`, `1234`, `password`, `root`, `secret`, `changeme`, `default`, `0000`, `1111`, `9999`, `mock-service-key`, `mock-anon-key`).
  - `timingSafeSecretEqual(provided, expected)` — uses `crypto.timingSafeEqual` with SHA-256 normalization to prevent length/timing leaks.
  - `assertProductionServiceRoleKey()` — called in `createAdminClient()` when `NODE_ENV === 'production'` (outside test runner) to fail fast if `SUPABASE_SERVICE_ROLE_KEY` is missing or weak.
- **Integration**:
  - `lib/staff/actions.ts` (`verifyAdminElevationAction`): in `production`, requires configured `ADMIN_ELEVATION_PASSWORD` or `ADMIN_ELEVATION_PIN` (rejecting banned defaults) and disables demo aliases (`admin123`, `admin`, `8888`, `1234`). In `development`/`test`, preserves existing test/demo behavior.
  - `lib/terminal/actions.ts`: in `production`, resolves master admin PIN strictly from `ADMIN_ELEVATION_PIN` / `ADMIN_ELEVATION_PASSWORD` instead of hardcoded `"8888"`.

### 1.4 Docker Compose Hardening
- **Decision**: Replace `${DATABASE_USER:-postgres}` and `${DATABASE_PASSWORD:-postgres}` in `docker-compose.yml` with required-variable assertions (`${DATABASE_USER:?DATABASE_USER must be set}`, `${DATABASE_PASSWORD:?DATABASE_PASSWORD must be set}`) and pass `${ADMIN_ELEVATION_PASSWORD:?ADMIN_ELEVATION_PASSWORD must be set}` and `${ADMIN_ELEVATION_PIN:?ADMIN_ELEVATION_PIN must be set}`, plus `SPRING_PROFILES_ACTIVE=${SPRING_PROFILES_ACTIVE:-prod}`.
- **Developer Ergonomics**: Provide `.env.example` at the repository root with clearly marked placeholder values and local setup instructions.

---

## 2. Git History & `.gitignore` Security Audit

Executed `git log --all --full-history --stat -- "*.env*" "*.pem" "*.key" "*.dump" "*.bak" "*.p12" "*.jks"` across the full repository history:

| Artifact Category | Findings | Risk Assessment | Action Taken |
|---|---|---|---|
| `.env` / `.env.local` / `.env.production` | **0 commits** — never tracked in git history | Clean | Kept `.env*` in `.gitignore` |
| `.env.test` | 1 commit (`dbeeff6`, `SIAA-116`) containing Supabase's publicly documented local CLI demo JWTs (`iss: supabase-demo`) and `127.0.0.1:54422` local test port | Safe (public Supabase CLI demo keys, test-only) | Retained `!.env.test` for `npm test`; documented in `.env.example` |
| `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore` | **0 commits** — no private keys or certificates in git history | Clean | Added explicit ignore rules for all key/keystore extensions in `.gitignore` |
| `*.dump`, `*.bak`, `*.sql.gz`, `dump.sql` | **0 commits** — no DB dumps in git history | Clean | Added explicit ignore rules in `.gitignore` |
| Secret Rotation Needed? | **No** — zero live/production credentials were ever committed to git | Clean | No key rotation required |
