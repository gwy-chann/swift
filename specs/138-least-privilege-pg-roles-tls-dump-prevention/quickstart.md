# Verification & Quickstart Guide: SIAA-138 (`[SEC-02]`)

## 1. Automated Verification Suite (Next.js / Node Test Runner)

Run the full test suite (including the SIAA-138 database role, TLS, and Docker isolation verification suite):

```bash
npm test
```

Run only the SIAA-138 hardening tests:

```bash
node --import=./scripts/register-server-only-test-hook.mjs --env-file=.env.test --experimental-strip-types --test lib/security/__tests__/database-role-tls-hardening.test.ts
```

## 2. Typecheck & Lint Verification

```bash
npx tsc --noEmit
npm run lint
```

## 3. Spring Boot Security Policy Tests (Maven / Docker)

If Java 21 is installed locally:

```bash
cd swift-backend
./mvnw test -Dtest=SecretManagementValidatorTests,DatabaseSecurityPolicyTests
```

## 4. Production Docker Compose Validation

Validate the merged production compose configuration (confirming `swift-backend` has zero host `ports` and sits on `swift-internal` with `internal: true`):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml config
```

## 5. Manual PostgreSQL Verification Walkthrough (Against Hardened Postgres)

1. Connect as `swift_app` over TLS (`sslmode=require`):
   ```bash
   psql "postgresql://swift_app@<host>:5432/postgres?sslmode=require"
   ```
2. Verify Scenario 1 (must all fail with `ERROR: permission denied` / SQLSTATE `42501`):
   ```sql
   DROP TABLE public.products;
   CREATE ROLE attacker LOGIN;
   COPY public.products TO PROGRAM 'cat /etc/passwd';
   SELECT pg_read_file('/etc/passwd');
   ```
3. Verify Scenario 2 (unencrypted connection must be rejected by `pg_hba.prod.conf`):
   ```bash
   psql "postgresql://swift_app@<host>:5432/postgres?sslmode=disable"
   # Expected: FATAL: no pg_hba.conf entry for host "...", user "swift_app", database "postgres", no encryption
   ```
