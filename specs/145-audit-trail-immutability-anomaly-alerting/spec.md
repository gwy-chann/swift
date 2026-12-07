# Feature Specification: Make Security Audit Trail Append-Only, Tamper-Evident & Add Anomaly Alerting

**Feature Branch**: `feat/SIAA-145-audit-trail-immutability-anomaly-alerting`
**Jira Ticket**: [SIAA-145](https://the-three-devsketeers.atlassian.net/browse/SIAA-145) (Parent Epic: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136))
**Created**: 2026-12-08
**Status**: Ready for Implementation

---

## Use Case (Mike Cohn Format)

**As a** Store Owner & Compliance Auditor,
**I want to** enforce database-level append-only immutability on `security_audit_logs`, restrict reads strictly to `ADMIN` accounts, and surface high-severity security anomalies,
**so that** neither compromised staff accounts nor application bugs can alter or erase forensic evidence of unauthorized access or data export attempts.

---

## Background & Audit Findings

1. `supabase/migrations/20261012000003_security_audit_logs.sql` originally defined `FOR SELECT USING (true)` on `public.security_audit_logs` and did not explicitly revoke `UPDATE`/`DELETE`/`TRUNCATE` from `swift_app` or protect against `TRUNCATE` statements. While `20261208000000_revoke_anon_enforce_role_scoped_rls.sql` (SIAA-137) tightened RLS and `20261208010000_least_privilege_app_roles.sql` (SIAA-138) introduced `swift_app`, a dedicated forensic immutability migration is required to guarantee:
   - Explicit revocation of `UPDATE`, `DELETE`, and `TRUNCATE` on `public.security_audit_logs` from `PUBLIC`, `anon`, `authenticated`, and `swift_app`.
   - `BEFORE UPDATE OR DELETE` row-level trigger AND `BEFORE TRUNCATE` statement-level trigger raising an immutability exception (`integrity_constraint_violation`).
   - Strict `ADMIN`-only `SELECT` RLS policy (`security_audit_logs_select_admin`).
   - Tamper-evident SHA-256 hash chaining (`prev_hash`, `entry_hash`) computed automatically on `BEFORE INSERT` using PostgreSQL built-in `sha256()`.
   - Structured `event_type` and `target_resource` columns with B-tree indexing for rapid anomaly filtering.
2. Event names across Next.js (`lib/admin/audit-actions.ts`) and Spring Boot (`SecurityAuditService`) are currently free-form strings without a canonical shared taxonomy.
3. `getSecurityAuditLogsAction` in Next.js currently lacks a server-side `ADMIN` session guard and falls back to in-memory seed records for any caller.
4. `app/admin/logs/page.tsx` and `components/admin/logs/audit-logs-tab-view.tsx` do not yet expose the Security Audit Log tab or highlight repeated high-severity anomalies (`BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, `DATA_EXPORT_DENIED`).
5. Spring Boot `SecurityConfig.accessDeniedHandler` logs `403` denials to application stdout/stderr but does not persist `RBAC_DENIED` records into `public.security_audit_logs` for non-export endpoints.

---

## User Scenarios & Acceptance Criteria (Gherkin)

### User Story 1 — Database-Level Append-Only Immutability & Tamper Evidence (Priority: P1)

**Scenario 1: Audit log records cannot be modified or deleted by application roles**
- **Given** an entry exists in `public.security_audit_logs`,
- **When** any application role (`swift_app`, `authenticated`, `anon`) executes `UPDATE`, `DELETE`, or `TRUNCATE` against `public.security_audit_logs`,
- **Then** PostgreSQL rejects the operation via revoked privileges (`REVOKE UPDATE, DELETE, TRUNCATE`) and immutable `BEFORE UPDATE OR DELETE` and `BEFORE TRUNCATE` triggers raising an `integrity_constraint_violation` exception.

**Scenario 1b: Audit log entries are cryptographically hash-chained on insert**
- **Given** a new security event is appended to `public.security_audit_logs`,
- **When** the `BEFORE INSERT` trigger executes,
- **Then** PostgreSQL links `prev_hash` to the immediately preceding record's `entry_hash` (or `'GENESIS'` for the first record) and computes a deterministic SHA-256 `entry_hash` over `(prev_hash, timestamp, user_email, event_type, action, severity, terminal_ip, target_resource, metadata)`.

### User Story 2 — High-Severity Anomaly Surfacing & Admin-Only Audit View (Priority: P1)

**Scenario 2: High-severity security anomalies are highlighted in the Admin Security Audit view**
- **Given** repeated `BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, or `DATA_EXPORT_DENIED` (alias `EXPORT_DENIED`) events occur,
- **When** an authenticated `ADMIN` opens the Admin Security Audit Log view (`/admin/logs` -> Security Audit & Anomalies tab),
- **Then** high-severity security events are filterable by event taxonomy and severity, badge-highlighted with an active anomaly alert summary banner, and show actor (`userEmail`), IP (`terminalIp`), target resource (`targetResource`), and timestamp, while non-admin users cannot access the view or underlying data (`401`/`403` with zero rows returned).

### User Story 3 — Cross-Stack Standardized Event Taxonomy (Priority: P1)

**Scenario 3: Next.js and Spring Boot emit and query the canonical security event taxonomy**
- **Given** security events occur across authentication, authorization, role administration, and data export flows,
- **When** Next.js (`logSecurityEventAction`) or Spring Boot (`SecurityAuditService`) records or queries events,
- **Then** both stacks enforce and support the canonical taxonomy:
  - `AUTH_FAILURE`
  - `BRUTE_FORCE_LOCKOUT`
  - `RBAC_DENIED`
  - `ADMIN_ELEVATION`
  - `ROLE_CHANGED`
  - `DATA_EXPORT_COMPLETED`
  - `DATA_EXPORT_DENIED`
  and preserve backward compatibility with existing operational audit entries (`GENERAL`).

---

## Functional Requirements

- **FR-001**: Provide Supabase migration `supabase/migrations/20261208020000_security_audit_immutability_and_taxonomy.sql` that:
  - Revokes `UPDATE`, `DELETE`, and `TRUNCATE` on `public.security_audit_logs` from `PUBLIC`, `anon`, `authenticated`, and `swift_app`.
  - Attaches/re-enforces `BEFORE UPDATE OR DELETE` row trigger and `BEFORE TRUNCATE` statement trigger raising `integrity_constraint_violation`.
  - Enforces strict `ADMIN`-only `SELECT` RLS policy (`security_audit_logs_select_admin`) using `(SELECT private.has_any_role(ARRAY['admin']::public.user_role[]))`.
  - Adds nullable/indexed columns `event_type`, `target_resource`, `prev_hash`, `entry_hash` and a `BEFORE INSERT` SHA-256 hash-chaining trigger.
  - Updates `public.log_security_event(p_action, p_severity, p_terminal_ip, p_metadata)` to automatically derive and populate `event_type` and `target_resource` while keeping the 4-argument signature 100% backward-compatible.
- **FR-002**: Define canonical `SecurityEventType` taxonomy in both TypeScript (`lib/security/audit-taxonomy.ts`) and Java (`com.swift.common.security.SecurityEventType`) covering all 7 required event types plus `GENERAL` fallback.
- **FR-003**: Implement anomaly detection (`detectSecurityAnomalies` in TypeScript and `getSecurityAnomalies` in Spring Boot `SecurityAuditService` + `GET /api/v1/admin/audit/security/anomalies`) surfacing repeated `BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, and `DATA_EXPORT_DENIED` events with counts, actors, terminal IPs, target resources, and latest timestamps.
- **FR-004**: Enforce strict server-side `ADMIN` authorization on `getSecurityAuditLogsAction` in Next.js so unauthenticated (`401`) or non-admin (`403`) callers receive zero rows and trigger an `RBAC_DENIED` security audit record.
- **FR-005**: Persist `RBAC_DENIED` events from Spring Boot's `SecurityConfig.accessDeniedHandler` whenever an authenticated non-admin caller receives HTTP `403 Forbidden` on a non-export protected URI.
- **FR-006**: Wire the **Security Audit & Anomalies** tab into `/admin/logs` (`app/admin/logs/page.tsx` and `components/admin/logs/audit-logs-tab-view.tsx`) and enhance `components/admin/logs/audit-logs-table.tsx` with:
  - High-severity anomaly alert banner (highlighting repeated `BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, `DATA_EXPORT_DENIED` events).
  - Event type filter dropdown & "Anomalies Only" quick filter toggle.
  - Distinct badge highlighting for event types and severities using SWIFT semantic design tokens (zero hardcoded colors).
  - Dedicated **Target Resource** column alongside **Timestamp**, **Actor**, **Event / Severity**, **Action**, and **Terminal IP**.

---

## Business Invariants & Security Constraints

1. **Zero-Mutation Forensic Guarantee**: Neither `anon`, `authenticated`, nor `swift_app` may ever `UPDATE`, `DELETE`, or `TRUNCATE` any row in `public.security_audit_logs`.
2. **Fail-Closed Admin Reads**: Non-admin or unauthenticated calls to `getSecurityAuditLogsAction`, `GET /api/v1/admin/audit/security`, or `GET /api/v1/admin/audit/security/anomalies` MUST fail closed (`401`/`403`) with zero rows returned and zero fallback to cached/seed data.
3. **SWIFT Design Token Compliance**: All UI badges, anomaly alert banners, filters, and table highlights MUST use canonical semantic Tailwind v4 tokens (`bg-danger-light`, `text-danger`, `border-danger/30`, `bg-accent-light`, `text-accent`, `bg-info-light`, `text-info`, `bg-bg-card`, `bg-bg-surface`, etc.) with zero hardcoded hex/rgb values.
4. **Backward Compatibility**: All existing 4-argument calls to `public.log_security_event(...)`, existing `audit-actions.test.ts`, `export-governance.test.ts`, and `SecurityAuditControllerTests` MUST continue to pass without regression.
