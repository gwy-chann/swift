# Research & Architecture Decisions: SIAA-145

**Feature**: `[SEC-09] Make Security Audit Trail Append-Only, Tamper-Evident & Add Anomaly Alerting`
**Date**: 2026-12-08

---

## 1. Existing Database & Migration State

- **`20261012000003_security_audit_logs.sql`** (SIAA-62): Created `public.security_audit_logs`, row-level `BEFORE UPDATE OR DELETE` trigger `trigger_prevent_security_audit_log_tampering`, revoked `UPDATE, DELETE, TRUNCATE` from `public, anon, authenticated`, and defined `public.log_security_event(TEXT, TEXT, TEXT, JSONB)`. Originally used `FOR SELECT USING (true)`.
- **`20261208000000_revoke_anon_enforce_role_scoped_rls.sql`** (SIAA-137): Revoked all `anon`/`PUBLIC` privileges on `public`, created `private.has_any_role(...)`, and replaced `security_audit_logs_select_policy` with `security_audit_logs_select_admin` (`(SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))`).
- **`20261208010000_least_privilege_app_roles.sql`** (SIAA-138): Provisioned `swift_app` (`NOSUPERUSER NOBYPASSRLS`) with `GRANT SELECT, INSERT ON TABLE public.security_audit_logs TO swift_app`.

### Gaps Identified for SIAA-145
1. `REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.security_audit_logs FROM PUBLIC, anon, authenticated, swift_app` is not explicitly asserted in a single dedicated migration for `swift_app`.
2. `TRUNCATE` is not blocked by a `BEFORE TRUNCATE` statement-level trigger (Postgres `BEFORE UPDATE OR DELETE` triggers do not intercept `TRUNCATE`).
3. No tamper-evident cryptographic hash chain (`prev_hash`, `entry_hash`) exists on `public.security_audit_logs`.
4. No indexed `event_type` or `target_resource` columns exist for structured taxonomy queries.

### Decision: Native PostgreSQL `sha256()` Hash Chaining
- PostgreSQL 11+ includes built-in `sha256(bytea)` (`encode(sha256(convert_to(..., 'UTF8')), 'hex')`) without requiring `pgcrypto` extension installation.
- A `BEFORE INSERT` trigger (`trigger_chain_security_audit_log_hash`) computes `prev_hash` from the latest record's `entry_hash` (defaulting to `'GENESIS'`) and derives `entry_hash` deterministically.
- `public.log_security_event(p_action, p_severity, p_terminal_ip, p_metadata)` retains its 4-argument signature and derives `event_type` and `target_resource` from `p_metadata` or `p_action`.

---

## 2. Stack Constraints (Next.js App Router, Spring Boot 3.4, Tailwind CSS v4)

- **Next.js Server Actions (`lib/admin/audit-actions.ts`)**:
  - Must enforce server-side `ADMIN` session verification via `getServerSession()` (and `memoryCookieJar` for deterministic Node `node:test` suites, matching `lib/security/export-governance.ts`).
  - Must NOT fall back to `memoryAuditLogs` when authorization fails (fail closed with `401`/`403` and zero rows).
- **Spring Boot (`swift-backend`)**:
  - `SecurityAuditController` is already annotated with `@PreAuthorize("hasRole('ADMIN')")` and exposes only `GET /api/v1/admin/audit/security`, `POST /api/v1/admin/audit/security`, and `GET /api/v1/admin/audit/security/export` (zero `PUT`/`PATCH`/`DELETE` endpoints).
  - Adding `GET /api/v1/admin/audit/security/anomalies` and optional `eventType` / `anomaliesOnly` query params on `GET /api/v1/admin/audit/security` aligns backend and frontend filtering.
  - `SecurityConfig.accessDeniedHandler` will invoke `SecurityAuditService` (via `ObjectProvider<SecurityAuditService>` to avoid circular bean dependencies) to persist `RBAC_DENIED` events for non-export 403 denials.
  - Note on H2 Test Profile: `SecurityAuditControllerTests` uses `auditLogRepository.deleteAll()` in `@BeforeEach`, so JPA entity `@PreRemove` must NOT block test cleanup in H2; immutability is enforced at PostgreSQL (grants + triggers) and API/Service boundaries (no update/delete methods or HTTP verbs).
- **Tailwind CSS v4 & SWIFT Design Tokens**:
  - `app/globals.css` defines semantic tokens (`--color-danger`, `--color-danger-light`, `--color-accent`, `--color-accent-light`, `--color-info`, `--color-info-light`, `--color-primary`, `--color-bg-card`, `--color-bg-surface`, `--color-border`, etc.).
  - All new anomaly alerts, event taxonomy badges, and filter controls strictly use semantic token utility classes and canonical Tailwind v4 syntax.
