# Technical Implementation Plan: Fail-Fast Secret Management (`SIAA-139`)

## 1. Architecture & Boundary Map

```mermaid
flowchart LR
    subgraph SpringBoot["swift-backend (Spring Boot 3.3 / Java 21)"]
        APP_YML["application.yml\n(zero hardcoded defaults)"]
        LOCAL_YML["application-local.yml\n(local-only defaults)"]
        EPP["SecretManagementEnvironmentPostProcessor\n(META-INF/spring.factories)"]
        POST["StartupSecretValidator\n(@PostConstruct)"]
        POLICY["SecretPolicyValidator\n(pure policy + entropy rules)"]
        AUTH["StaffAuthService\n(constant-time compare, profile-gated demo aliases)"]
        EPP --> POLICY
        POST --> POLICY
    end

    subgraph NextJS["Next.js 16 App Router"]
        GUARD["lib/security/secret-guard.ts\n(import 'server-only')"]
        SUPA["lib/supabase/server.ts\n(import 'server-only' + prod service-role check)"]
        PRISMA["lib/prisma.ts\n(import 'server-only')"]
        STAFF["lib/staff/actions.ts\n(prod fail-closed admin elevation)"]
        TERM["lib/terminal/actions.ts\n(prod fail-closed terminal PIN)"]
        SUPA --> GUARD
        STAFF --> GUARD
        TERM --> GUARD
    end

    subgraph Infra["Infrastructure & Repo Hygiene"]
        COMPOSE["docker-compose.yml\n(required env vars, no :-postgres)"]
        ENV_EX[".env.example\n(sanitized placeholders)"]
        GITIG[".gitignore\n(block keys, dumps, .env*; allow !.env.example)"]
    end
```

---

## 2. File-by-File Implementation Plan

### Layer A: Tooling & Configuration Hygiene
1. `package.json`:
   - Add `"server-only"` to `dependencies`.
   - Update `"test"` script to `node --conditions=react-server --env-file=.env.test --experimental-strip-types --test --test-concurrency=1 "lib/**/__tests__/*.test.ts"`.
2. `.gitignore`:
   - Add `!.env.example`, private key patterns (`*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`), DB dump patterns (`*.dump`, `*.bak`, `*.sql.gz`, `dump.sql`, `backup*.sql`), and local Spring secret overrides (`application-prod.yml`, `application-local-secrets.yml`).
3. `.env.example`:
   - Document all Next.js, Supabase, Prisma, and Spring Boot environment variables with safe placeholder strings (zero real credentials).
4. `docker-compose.yml`:
   - Remove `:-postgres` fallbacks from `DATABASE_USER` and `DATABASE_PASSWORD`.
   - Require `${DATABASE_USER:?DATABASE_USER must be set}`, `${DATABASE_PASSWORD:?DATABASE_PASSWORD must be set}`, `${ADMIN_ELEVATION_PASSWORD:?ADMIN_ELEVATION_PASSWORD must be set}`, `${ADMIN_ELEVATION_PIN:?ADMIN_ELEVATION_PIN must be set}`, and default `SPRING_PROFILES_ACTIVE=${SPRING_PROFILES_ACTIVE:-prod}`.

### Layer B: Spring Boot Fail-Fast Secret Validation (`swift-backend/`)
1. `swift-backend/src/main/resources/application.yml`:
   - Replace `${DATABASE_URL:jdbc:...}`, `${DATABASE_USER:postgres}`, `${DATABASE_PASSWORD:postgres}`, `${ADMIN_ELEVATION_PASSWORD:admin123}`, `${ADMIN_ELEVATION_PIN:8888}` with fallback-free `${DATABASE_URL:}`, `${DATABASE_USER:}`, `${DATABASE_PASSWORD:}`, `${ADMIN_ELEVATION_PASSWORD:}`, `${ADMIN_ELEVATION_PIN:}`.
2. `swift-backend/src/main/resources/application-local.yml`:
   - Provide local-only development defaults (`localhost:5432`, `postgres`/`postgres`, `http://localhost:54321`, `admin123`, `"8888"`).
3. `swift-backend/src/main/java/com/swift/config/SecretValidationException.java`:
   - Custom runtime exception holding structured violation messages (never secret values).
4. `swift-backend/src/main/java/com/swift/config/SecretPolicyValidator.java`:
   - Stateless validator checking profile exemption (`local`/`test` only, fail-closed on empty or `prod`), required non-blank checks, banned default list, minimum length, and character-class/distinct-char entropy.
5. `swift-backend/src/main/java/com/swift/config/SecretManagementEnvironmentPostProcessor.java`:
   - Implements `EnvironmentPostProcessor` and `Ordered` (`Ordered.LOWEST_PRECEDENCE`) so all `application*.yml` and env vars are loaded before validation executes, failing before HikariCP/JPA initialization.
6. `swift-backend/src/main/resources/META-INF/spring.factories`:
   - Registers `org.springframework.boot.env.EnvironmentPostProcessor=com.swift.config.SecretManagementEnvironmentPostProcessor`.
7. `swift-backend/src/main/java/com/swift/config/StartupSecretValidator.java`:
   - `@Component` with `@PostConstruct` invoking `SecretPolicyValidator.validate(environment)` as defense-in-depth.
8. `swift-backend/src/main/java/com/swift/modules/auth/service/StaffAuthService.java`:
   - Remove `:admin123` and `:8888` from `@Value` annotations.
   - Inject `Environment` to gate demo elevation aliases (`admin123`, `admin`, `8888`, `1234`) strictly to `local`/`test` profiles.
   - Use `MessageDigest.isEqual` (UTF-8 bytes) for constant-time credential verification.

### Layer C: Next.js `server-only` & Production Secret Guards
1. `lib/security/secret-guard.ts`:
   - Starts with `import 'server-only';`.
   - Exports `BANNED_DEFAULT_SECRETS`, `SecretConfigurationError`, `isBannedDefaultSecret()`, `validateSecretValue()`, `timingSafeSecretEqual()`, `assertProductionServiceRoleKey()`, and `scanDirectoryForLeakedSecrets()`.
2. `lib/supabase/server.ts`:
   - Add `import 'server-only';` as line 1.
   - In `createAdminClient()`, enforce `assertProductionServiceRoleKey()` when `NODE_ENV === 'production'` and not running in test runner.
3. `lib/prisma.ts`:
   - Add `import 'server-only';` as line 1.
4. `lib/staff/actions.ts`:
   - Harden `verifyAdminElevationAction()` so in `NODE_ENV === 'production'` (outside test runner), hardcoded `'admin123'`, `'admin'`, `'8888'`, `'1234'` are rejected and only non-banned `ADMIN_ELEVATION_PASSWORD` / `ADMIN_ELEVATION_PIN` match via `timingSafeSecretEqual`.
5. `lib/terminal/actions.ts`:
   - Harden `verifyMasterPin` / `MASTER_ADMIN_PIN` so in `NODE_ENV === 'production'` (outside test runner), hardcoded `'8888'` is never used as a fallback.

### Layer D: Test Suites & Verification
1. `swift-backend/src/test/java/com/swift/config/SecretManagementValidatorTests.java`:
   - Unit & Spring Boot context tests for:
     - `prod` profile with missing `DATABASE_PASSWORD` / `ADMIN_ELEVATION_PASSWORD` / `ADMIN_ELEVATION_PIN` -> throws `SecretValidationException`.
     - `prod` profile with banned defaults (`postgres`, `admin123`, `8888`) -> throws `SecretValidationException`, and exception message does NOT contain the secret value.
     - `prod` profile with short/low-entropy secret -> throws `SecretValidationException` without leaking value.
     - Empty/default profile -> fail-closed (throws `SecretValidationException`).
     - `prod` profile with strong secrets -> passes cleanly.
     - `local` and `test` profiles -> exempt from strict prod rejection.
     - `StaffAuthService` in `prod` profile -> rejects `"admin123"` and `"8888"`, accepts configured strong secret.
2. `lib/security/__tests__/secret-management-hardening.test.ts`:
   - Verifies `application.yml` and `docker-compose.yml` contain zero hardcoded fallback secrets (`:postgres`, `:-postgres`, `:admin123`, `:8888`).
   - Verifies `application-local.yml` and `.env.example` exist and `.env.example` contains no real JWTs/secrets.
   - Verifies `.gitignore` ignores `.env*`, `*.pem`, `*.key`, `*.dump`, `*.bak` and allows `!.env.example`.
   - Verifies `lib/supabase/server.ts` and `lib/prisma.ts` contain `import 'server-only'` at the top.
   - Verifies importing `server-only` in a child Node process WITHOUT `--conditions=react-server` fails (proving Client Component import guard works).
   - Verifies `lib/security/secret-guard.ts` rejects missing, banned, and weak secrets without leaking values in error messages, and accepts strong secrets.
   - Verifies `scanDirectoryForLeakedSecrets()` catches leaked tokens and passes on clean bundles.
3. Production Next.js build verification (`npm run build`) + scanning `.next/static` for `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` credentials.
