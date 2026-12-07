# Quickstart & Verification Guide: Fail-Fast Secret Management (`SIAA-139`)

## 1. Local Development Setup

### Next.js Frontend
```bash
cp .env.example .env.local
# Populate local Supabase URL, anon key, service role key, and DB URL
npm run dev
```

### Spring Boot Backend (`swift-backend`)
Run explicitly with the `local` profile to load `application-local.yml`:
```bash
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
```

### Docker Compose
Set required secrets in `.env` (gitignored) or export them before running:
```bash
export DATABASE_USER=swift_app
export DATABASE_PASSWORD="StrongDbPassword!2026"
export ADMIN_ELEVATION_PASSWORD="StrongAdminElevation!2026"
export ADMIN_ELEVATION_PIN="948271"
docker compose up --build
```
If any required variable is omitted, `docker compose` aborts immediately before starting containers.

---

## 2. Verification Scenarios

### Scenario A: Spring Boot Fail-Fast Tests (JUnit 5 via Maven / Docker)
```bash
docker run --rm -v "$PWD/swift-backend:/workspace" -w /workspace maven:3.9-eclipse-temurin-21 mvn test -Dtest=SecretManagementValidatorTests,StaffAuthControllerTests
```
Expected: All tests pass, confirming `prod` refuses missing/weak/banned secrets (`postgres`, `admin123`, `8888`) without printing secret values.

### Scenario B: Next.js Security & Regression Tests
```bash
npx tsc --noEmit
npm run lint
npm test
```
Expected: TypeScript compiles cleanly, ESLint reports 0 errors, and all tests including `lib/security/__tests__/secret-management-hardening.test.ts` pass.

### Scenario C: Production Bundle Secret Scan
```bash
npm run build
# Scan .next/static for any occurrence of SUPABASE_SERVICE_ROLE_KEY or DATABASE_URL credentials
```
Expected: Build succeeds (confirming no Client Component imports `lib/supabase/server.ts` or `lib/prisma.ts`) and 0 secrets appear in `.next/static`.
