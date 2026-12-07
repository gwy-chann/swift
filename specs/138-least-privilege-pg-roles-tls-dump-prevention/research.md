# Technical Research & Architecture Decisions: SIAA-138 (`[SEC-02]`)

## 1. Stack & Baseline Audit

- **Frontend / BFF**: Next.js 16 (App Router) + Prisma 7 (`@prisma/adapter-pg`) + Supabase SSR.
- **Backend**: Spring Boot 3.3 (`swift-backend`) on Java 21 with HikariCP + PostgreSQL JDBC driver (`org.postgresql.Driver`).
- **Database**: PostgreSQL 17 (Supabase managed / self-hosted container).
- **Gateway & Orchestration**: Nginx (`gateway/nginx-strangler-gateway.conf`) + Docker Compose (`docker-compose.yml`).
- **Prior Security Hardening**:
  - `SIAA-137` (`supabase/migrations/20261208000000_revoke_anon_enforce_role_scoped_rls.sql`): Revoked `anon`/`PUBLIC` privileges, created `private.*` RBAC helpers, enabled RLS across all 16 `public` tables, capped PostgREST `max_rows = 200`.
  - `SIAA-139` (`SecretPolicyValidator.java`, `lib/security/secret-guard.ts`): Removed hardcoded fallback credentials from `application.yml` and `docker-compose.yml`, enforced fail-fast secret validation, added `server-only` boundaries, hardened `.gitignore` and `.env.example`.

## 2. Key Architectural Decisions

### Decision 1: Three-Tier PostgreSQL Role Separation
| Role | Attributes | Purpose |
| :--- | :--- | :--- |
| `swift_app` | `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS` | Runtime connections for `swift-backend` and Prisma. Cannot bypass RLS, run DDL, read server files, or run `COPY TO PROGRAM`. |
| `swift_migrator` | `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS` | Exclusively used by CI/CD deployment pipelines to execute schema migrations (`CREATE` on `public`). Never used at runtime. |
| `swift_backup` | `NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS` | Read-only backup role for audited, encrypted admin backup jobs. `NOLOGIN` by default; activated only via tightly controlled admin automation. |

**Rationale**: Following `supabase-postgres-best-practices` (least privilege + connection/timeout guardrails), `swift_app` also receives role-level timeouts (`statement_timeout = '15s'`, `idle_in_transaction_session_timeout = '30s'`, `lock_timeout = '5s'`) to prevent long-running dump queries or lock-starvation DoS.

### Decision 2: Granular Table Privileges (Mutable vs. Append-Only)
All 16 `public` tables from `TABLE_RLS_MANIFEST` (SIAA-137) are partitioned into two strict privilege tiers for `swift_app`:
- **Mutable Domain Tables (`SELECT, INSERT, UPDATE` — NO `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`)**:
  `profiles`, `products`, `motorcycle_models`, `product_fitments`, `labor_services`, `pricing_rules`, `staff_shifts`, `service_bays`, `work_orders`.
- **Append-Only Audit & Ledger Tables (`SELECT, INSERT` ONLY — NO `UPDATE`, `DELETE`, `TRUNCATE`)**:
  `transactions`, `transaction_items`, `security_audit_logs`, `stock_adjustment_logs`, `pricing_rules_audit_logs`, `service_rate_audit_logs`, `staff_shift_audit_logs`.

### Decision 3: Mandatory TLS Mode Allowlist
In PostgreSQL JDBC and libpq/node-postgres connection strings:
- **Allowed in Production**: `sslmode=require`, `sslmode=verify-ca`, `sslmode=verify-full`.
- **Rejected in Production**: Omitted `sslmode`, `sslmode=disable`, `sslmode=allow`, `sslmode=prefer`.
- **Rationale**: `sslmode=prefer` silently downgrades to plaintext on MITM or misconfigured servers. Enforcing `require` (minimum) or `verify-full` (recommended) eliminates downgrade attacks.

### Decision 4: Dual-Network Docker Production Isolation
- `docker-compose.yml` remains usable for local developer workflows (keeps `8080:8080` for local debugging if needed, while still requiring non-default env vars).
- `docker-compose.prod.yml` is the mandatory production compose override:
  - Uses `ports: !reset []` + `expose: ["8080"]` on `swift-backend` so port `8080` is NEVER published on the host interface.
  - Defines `swift-internal` with `internal: true` (no external/internet routing) for `swift-backend` and `postgres` (with zero host `ports` on `postgres`), while `strangler-gateway` bridges `swift-edge` (ports `80`/`443`) to `swift-internal`.
  - Mounts `infra/postgres/postgresql.prod.conf` and `infra/postgres/pg_hba.prod.conf` read-only into the hardened PostgreSQL service.

### Decision 5: Zero Plaintext Credentials in Migrations & Error Messages
- `20261208010000_least_privilege_app_roles.sql` creates roles without `PASSWORD '...'` literals; passwords are set out-of-band via CI/secrets manager.
- `DatabaseSecurityPolicyValidator.java` and `lib/security/database-guard.ts` redact/omit credentials from all error messages.
