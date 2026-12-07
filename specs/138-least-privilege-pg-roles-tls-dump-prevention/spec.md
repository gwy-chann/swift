# Feature Specification: Enforce Least-Privilege PostgreSQL App Roles, Mandatory TLS & Database Dump Prevention

**Feature Branch**: `feat/SIAA-138-least-privilege-pg-roles-tls-dump-prevention`  
**Jira Ticket**: [SIAA-138](https://the-three-devsketeers.atlassian.net/browse/SIAA-138) (`[SEC-02]`)  
**Parent Epic**: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136) — Application, Database & Infrastructure Security Hardening (Zero-Exfiltration Defense-in-Depth)  
**Dependencies**: SIAA-137 (`[SEC-01]`, Done), SIAA-139 (`[SEC-03]`, Done)  
**Created**: 2026-12-08  
**Status**: Approved for Implementation  

---

## User Story (Mike Cohn Format)

**As an** Infrastructure & Security Administrator,  
**I want to** run the SWIFT backend on a least-privilege non-superuser PostgreSQL role over mandatory TLS within an isolated private network and restrict database backup/dump access,  
**So that** even if the application layer is compromised, attackers cannot execute `pg_dump`, `COPY TO PROGRAM`, schema drops, or connect directly to PostgreSQL from the public network to download the database.

---

## Background & Audit Findings

Prior to SIAA-138:
1. `swift-backend/src/main/resources/application.yml` and `docker-compose.yml` previously allowed superuser (`postgres`) connections with `sslmode=prefer` and published `swift-backend` port `8080` directly on the host interface.
2. Superuser accounts implicitly hold `BYPASSRLS`, can execute arbitrary DDL (`DROP TABLE`, `CREATE ROLE`), read/write server files (`pg_read_server_files`, `COPY ... TO PROGRAM`), and dump the entire database.
3. No production Docker Compose override (`docker-compose.prod.yml`) or hardened PostgreSQL server configuration (`postgresql.prod.conf`, `pg_hba.prod.conf`) existed to enforce TLS-only connections (`hostssl`) and block external access to ports `5432`/`54422` and `8080`.
4. Neither Spring Boot (`SecretPolicyValidator`) nor Next.js/Prisma (`lib/prisma.ts`) rejected superuser database roles or non-TLS connection strings (`sslmode=disable`, `sslmode=prefer`, or omitted `sslmode`) in production environments.
5. No formal, encrypted, admin-only database backup and dump-prevention runbook existed to govern legitimate DR backups while forbidding ad-hoc developer `pg_dump` downloads.

---

## Acceptance Criteria (Gherkin)

### Scenario 1: Application database role cannot bypass RLS, run DDL, or execute server-side file dumps
- **Given** `swift-backend` connects to PostgreSQL using the dedicated `swift_app` role,
- **When** a query attempts `DROP TABLE`, `CREATE ROLE`, `COPY ... TO PROGRAM`, or `pg_read_server_files`,
- **Then** PostgreSQL rejects the statement with `insufficient_privilege` (SQLSTATE `42501`).

### Scenario 2: Non-TLS connections and direct external DB port access are rejected in production
- **Given** the production deployment uses hardened `docker-compose.prod.yml` and PostgreSQL config (`postgresql.prod.conf` + `pg_hba.prod.conf`),
- **When** an external client attempts to connect directly to port `5432`/`54422` or connect without TLS (`sslmode=disable`),
- **Then** the network firewall/Docker internal bridge binding blocks external access and PostgreSQL rejects unencrypted connections.

### Scenario 3: Production backend and Prisma clients fail fast on superuser roles or weak TLS modes
- **Given** `swift-backend` runs under a non-local profile (`prod`, `staging`, or unset default) or Next.js runs with `NODE_ENV=production`,
- **When** `DATABASE_USER` is a banned superuser role (e.g. `postgres`, `supabase_admin`, `root`) OR `DATABASE_URL` omits `sslmode` or sets `sslmode=disable|allow|prefer`,
- **Then** the application fails fast during startup/initialization with an explicit policy violation error without echoing raw credentials.

### Scenario 4: Role separation between runtime application, CI/CD migrations, and encrypted backups
- **Given** the PostgreSQL role migration is applied,
- **When** inspecting database roles and privileges,
- **Then**:
  - `swift_app` has `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`, zero DDL (`CREATE` revoked on `public`), `SELECT/INSERT/UPDATE` only on mutable application tables, `SELECT/INSERT` only on append-only audit/transaction tables, and `EXECUTE` only on approved application RPCs.
  - `swift_migrator` is a separate non-superuser role reserved exclusively for CI/CD schema migrations.
  - `swift_backup` is a `NOLOGIN` read-only role reserved exclusively for audited, encrypted admin backup jobs.

---

## Functional Requirements

- **FR-001 (Least-Privilege `swift_app` Role)**: Create a dedicated PostgreSQL role `swift_app` with `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`, bounded session timeouts (`statement_timeout`, `idle_in_transaction_session_timeout`, `lock_timeout`), and zero memberships in dangerous predefined roles (`pg_read_server_files`, `pg_write_server_files`, `pg_execute_server_program`, `pg_read_all_data`, `pg_write_all_data`).
- **FR-002 (Table & RPC Privilege Scopes)**: Grant `swift_app` ONLY `USAGE` on `public`, `SELECT, INSERT, UPDATE` on mutable application tables, `SELECT, INSERT` on append-only audit/ledger tables, `USAGE, SELECT` on `public` sequences, and `EXECUTE` on approved application RPCs. Explicitly revoke `CREATE` on `public` and grant zero access to `private`, `auth`, or `storage` schemas.
- **FR-003 (Separate Migration & Backup Roles)**: Provision `swift_migrator` (CI/CD DDL only) and `swift_backup` (`NOLOGIN` read-only backup role) so runtime workloads never hold schema-altering or bulk-dump privileges.
- **FR-004 (Mandatory Production TLS & Non-Superuser Enforcement in Spring Boot)**: Extend Spring Boot fail-fast startup validation (`DatabaseSecurityPolicyValidator` + `SecretPolicyValidator`) to reject superuser `DATABASE_USER` values and require `sslmode=require`, `sslmode=verify-ca`, or `sslmode=verify-full` on `DATABASE_URL` in non-local/non-test profiles.
- **FR-005 (Mandatory Production TLS & Non-Superuser Enforcement in Next.js/Prisma)**: Add `lib/security/database-guard.ts` (`server-only`) and wire `lib/prisma.ts` so production connections reject superuser usernames and require `sslmode=require|verify-ca|verify-full`.
- **FR-006 (Production Docker Network Isolation)**: Provide `docker-compose.prod.yml` removing host port publishing on `swift-backend` (`8080`) and isolating backend and PostgreSQL traffic to an `internal: true` Docker bridge network so only `strangler-gateway` (Nginx) is externally reachable.
- **FR-007 (Hardened PostgreSQL TLS & HBA Config)**: Provide `infra/postgres/postgresql.prod.conf` (`ssl = on`, `ssl_min_protocol_version = 'TLSv1.2'`, `password_encryption = 'scram-sha-256'`) and `infra/postgres/pg_hba.prod.conf` (`hostnossl all all all reject`, `hostssl` restricted to internal subnets with `scram-sha-256`).
- **FR-008 (Encrypted Admin-Only Backup Runbook)**: Document and enforce encrypted, admin-only database backup procedures in `docs/security/database-backup-and-hardening-runbook.md` prohibiting unauthenticated or developer-level ad-hoc `pg_dump` downloads to local machines.

---

## Business & Security Invariants

1. **Zero Hardcoded Passwords in SQL**: Role creation SQL MUST NOT embed plaintext passwords; credentials are injected via secrets manager / `ALTER ROLE` at provisioning time.
2. **Fail-Closed Defaults**: Missing `SPRING_PROFILES_ACTIVE` or `NODE_ENV=production` MUST enforce strict TLS and non-superuser checks.
3. **Zero Credential Leakage**: Policy violation error messages MUST NEVER echo raw passwords or full connection strings containing credentials.
4. **Local Developer Ergonomics Preserved**: `SPRING_PROFILES_ACTIVE=local`/`test` and `NODE_ENV=development`/`test` continue working with local Supabase (`127.0.0.1:54422`) without breaking existing workflows.
