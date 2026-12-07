# Implementation Tasks: SIAA-138 (`[SEC-02]`)

## Phase 1: Database Role Hardening & PostgreSQL TLS Config
- [x] **T001**: Create `supabase/migrations/20261208010000_least_privilege_app_roles.sql` provisioning `swift_app`, `swift_migrator`, and `swift_backup` with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`, revoking `CREATE` on `public` and dangerous predefined roles, granting least-privilege table/sequence/RPC permissions, and applying safe session timeouts.
- [x] **T002**: Create `infra/postgres/postgresql.prod.conf` enforcing `ssl = on`, `ssl_min_protocol_version = 'TLSv1.2'`, `password_encryption = 'scram-sha-256'`, and safe connection/logging defaults.
- [x] **T003**: Create `infra/postgres/pg_hba.prod.conf` enforcing `hostnossl all all all reject` and `hostssl` with `scram-sha-256` restricted to private internal subnets.

## Phase 2: Spring Boot & Next.js/Prisma Mandatory TLS & Non-Superuser Guards
- [x] **T004**: Create `swift-backend/src/main/java/com/swift/config/DatabaseSecurityPolicyValidator.java` rejecting banned superuser roles and enforcing `sslmode=require|verify-ca|verify-full` in non-local/non-test profiles, and wire it into `SecretPolicyValidator.java`.
- [x] **T005**: Harden `swift-backend/src/main/resources/application.yml` (`statement_timeout`, `ACTUATOR_HEALTH_SHOW_DETAILS:never`) and add `swift-backend/src/test/java/com/swift/config/DatabaseSecurityPolicyTests.java`.
- [x] **T006**: Create `lib/security/database-guard.ts` (`server-only`) exporting `DATABASE_HARDENING_MANIFEST`, `validateDatabaseConnectionUrl`, and `assertProductionDatabaseConfig`, and wire production enforcement into `lib/prisma.ts`.

## Phase 3: Production Docker Network Isolation & Backup Runbook
- [x] **T007**: Create `docker-compose.prod.yml` isolating `swift-backend` and `postgres` onto `swift-internal` (`internal: true`) with zero host port publishing on `8080`, `5432`, or `54422`, and update `.env.example` with `swift_app` and `sslmode=require` production guidance.
- [x] **T008**: Create `docs/security/database-backup-and-hardening-runbook.md` documenting encrypted, admin-only database backups and ad-hoc `pg_dump` prevention.

## Phase 4: Automated Verification & Convergence
- [x] **T009**: Create `lib/security/__tests__/database-role-tls-hardening.test.ts` validating all SQL role invariants, TLS/HBA configs, Docker Compose isolation, Spring Boot validator logic, Next.js `database-guard.ts` behavior, and backup runbook sections.
- [x] **T010**: Run `npx tsc --noEmit`, `npm run lint`, `npm test`, and `graphify . --update` inside the worktree.
- [x] **T011**: Create atomic commits following `.agents/rules/atomic-commit.md`, push branch, and open Pull Request.
