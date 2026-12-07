# Technical Implementation Plan: SIAA-138 (`[SEC-02]`)

## 1. Architecture & Layer Boundary Mapping

| Layer | Target Files | Responsibility |
| :--- | :--- | :--- |
| **Database (PostgreSQL / Supabase)** | `supabase/migrations/20261208010000_least_privilege_app_roles.sql` | Provision `swift_app`, `swift_migrator`, `swift_backup`; revoke DDL & dangerous predefined roles; grant least-privilege table/sequence/RPC access; enforce role session timeouts. |
| **Database Server Config** | `infra/postgres/postgresql.prod.conf`, `infra/postgres/pg_hba.prod.conf` | Enforce `ssl = on`, `TLSv1.2+`, `scram-sha-256`, `hostnossl ... reject`, internal-only `hostssl` allowlist. |
| **Docker Production Isolation** | `docker-compose.prod.yml`, `.env.example` | Remove host port publishing on `swift-backend` (`8080`) and `postgres` (`5432`/`54422`); isolate backend & DB on `swift-internal` (`internal: true`); keep only Nginx `strangler-gateway` externally reachable. |
| **Spring Boot Backend** | `swift-backend/src/main/java/com/swift/config/DatabaseSecurityPolicyValidator.java`, `SecretPolicyValidator.java`, `application-prod.yml`, `DatabaseSecurityPolicyTests.java` | Fail-fast enforcement in non-local/non-test profiles: reject banned superuser `DATABASE_USER` and require `sslmode=require|verify-ca|verify-full` on `DATABASE_URL` without leaking credentials. |
| **Next.js / Prisma Guardrails** | `lib/security/database-guard.ts`, `lib/prisma.ts` | Server-only manifest (`DATABASE_HARDENING_MANIFEST`) + runtime production validator for `DATABASE_URL` (non-superuser + mandatory TLS). |
| **Security Operations Runbook** | `docs/security/database-backup-and-hardening-runbook.md` | Encrypted, admin-only database backup workflow, role separation policy, and prohibition of local ad-hoc `pg_dump` downloads. |
| **Verification Suite** | `lib/security/__tests__/database-role-tls-hardening.test.ts` | Automated assertions covering migration SQL invariants, PostgreSQL TLS/HBA configs, `docker-compose.prod.yml` port/network isolation, Spring Boot validator rules, Next.js `database-guard.ts` behavior, and backup runbook completeness. |

## 2. Atomic Commit Plan

1. **Unit 1 (Specs)**: `docs(specs): [SIAA-138] add 8-artifact SpecKit package for least-privilege PG roles and TLS hardening`
2. **Unit 2 (Database Migration & Postgres Config)**: `feat(db): [SIAA-138] provision least-privilege swift_app, swift_migrator, and swift_backup roles with TLS configs`
3. **Unit 3 (Backend & Infrastructure Hardening)**: `feat(security): [SIAA-138] enforce non-superuser and mandatory TLS in Spring Boot, Prisma, and prod Docker Compose`
4. **Unit 4 (Backup Runbook & Verification Tests)**: `test(security): [SIAA-138] add database backup runbook and automated role/TLS/isolation hardening suite`
5. **Unit 5 (Tasks Sync)**: `docs(specs): [SIAA-138] mark implementation tasks complete`

## 3. Risk & Compatibility Mitigation

- **Local Development**: `docker-compose.yml` and `application-local.yml` remain intact for local developer workstations; `docker-compose.prod.yml` and `application-prod.yml` enforce production lock-down.
- **Zero Credential Leakage**: Every exception message in `DatabaseSecurityPolicyValidator.java` and `lib/security/database-guard.ts` reports only the env var name and rule violation — never passwords or raw connection URLs.
- **No Existing Test Regressions**: `lib/prisma.ts` enforces strict TLS/non-superuser validation only when `NODE_ENV === 'production'`, keeping `.env.test` local test execution unaffected.
