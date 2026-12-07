# Implementation Tasks: Fail-Fast Secret Management (`SIAA-139`)

## Phase 1: Tooling, Dependencies & Repository Hygiene
- [x] **T001**: Install/add `server-only` to `package.json` and update `"test"` script with `--conditions=react-server` / dedicated `server-only` test loader hook.
- [x] **T002**: Harden `.gitignore` (block private keys, keystores, DB dumps, local secret overrides; allow `!.env.example`) and create sanitized `.env.example`.
- [x] **T003**: Remove hardcoded `:-postgres` fallbacks from `docker-compose.yml` and enforce required environment variable syntax (`:?`).

## Phase 2: Spring Boot Fail-Fast Secret Management (`swift-backend/`)
- [x] **T004**: Remove hardcoded fallback secrets (`postgres`, `admin123`, `8888`) from `swift-backend/src/main/resources/application.yml` and create `swift-backend/src/main/resources/application-local.yml` for local-only defaults.
- [x] **T005**: Implement `SecretValidationException`, `SecretPolicyValidator`, `SecretManagementEnvironmentPostProcessor` (+ `META-INF/spring.factories`), and `StartupSecretValidator` (`@PostConstruct`).
- [x] **T006**: Remove hardcoded `@Value` fallbacks and unconditional demo aliases from `StaffAuthService.java`; gate demo aliases strictly to `local`/`test` profiles and use constant-time comparison.
- [x] **T007**: Write and run JUnit 5 tests in `SecretManagementValidatorTests.java` and verify `StaffAuthControllerTests.java` passes.

## Phase 3: Next.js Server-Only Guards & Production Secret Validation
- [x] **T008**: Create `lib/security/secret-guard.ts` (with `import 'server-only'`) implementing secret validation, banned default checks, constant-time comparison, production service-role key check, and `.next/static` bundle scanner.
- [x] **T009**: Add `import 'server-only';` to `lib/supabase/server.ts` and `lib/prisma.ts`, and enforce `assertProductionServiceRoleKey()` in `createAdminClient()` in production.
- [x] **T010**: Harden `lib/staff/actions.ts` (`verifyAdminElevationAction`) and `lib/terminal/actions.ts` (`MASTER_ADMIN_PIN`) so hardcoded `'admin123'`/`'8888'` fallbacks are disabled in production.
- [x] **T011**: Write and run `lib/security/__tests__/secret-management-hardening.test.ts`.

## Phase 4: Full Verification, Graphify Sync & PR
- [x] **T012**: Run `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` + `.next/static` secret scan, and Maven JUnit test suite.
- [x] **T013**: Trigger `graphify . --update` to keep knowledge graph in sync.
- [x] **T014**: Stage and commit atomically by architectural layer, rebase onto `origin/main`, push branch, open PR via `gh pr create`, and prune worktree.
