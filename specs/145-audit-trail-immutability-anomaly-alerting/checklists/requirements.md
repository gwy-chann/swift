# Requirements Quality Checklist: SIAA-145

**Feature**: `[SEC-09] Make Security Audit Trail Append-Only, Tamper-Evident & Add Anomaly Alerting`
**Spec Reference**: [spec.md](file:///c:/Users/Roselle%20Tabuena/workspace/swift/swift/.worktrees/SIAA-145/specs/145-audit-trail-immutability-anomaly-alerting/spec.md)

---

## 1. Completeness & Traceability
- [x] Every Jira acceptance criterion (Scenario 1 & Scenario 2) is mapped to explicit Gherkin scenarios and functional requirements.
- [x] All 7 canonical event types (`AUTH_FAILURE`, `BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, `ADMIN_ELEVATION`, `ROLE_CHANGED`, `DATA_EXPORT_COMPLETED`, `DATA_EXPORT_DENIED`) are enumerated consistently across DB, Next.js, and Spring Boot.
- [x] All target PostgreSQL roles (`PUBLIC`, `anon`, `authenticated`, `swift_app`) are explicitly covered in `REVOKE UPDATE, DELETE, TRUNCATE`.

## 2. Security & Immutability Invariants
- [x] Database rejects `UPDATE`, `DELETE`, and `TRUNCATE` via both privilege revocation AND `BEFORE UPDATE OR DELETE` + `BEFORE TRUNCATE` triggers.
- [x] `SELECT` RLS policy on `public.security_audit_logs` is strictly restricted to authenticated `ADMIN` users (no `USING (true)`).
- [x] Tamper-evident SHA-256 hash chain (`prev_hash`, `entry_hash`) is computed automatically on insert without external extension dependencies.
- [x] Non-admin and unauthenticated callers to Next.js Server Actions and Spring Boot audit endpoints fail closed (`401`/`403`) with zero rows returned and emit `RBAC_DENIED`.

## 3. UI, Accessibility (WCAG 2.1 AA) & SWIFT Design Tokens
- [x] Zero hardcoded hex/rgb color values in any component (`AuditLogsTable`, `AuditLogsTabView`).
- [x] Anomaly alert banner uses `role="alert"` / `aria-live="polite"` with high-contrast semantic tokens (`bg-danger-light text-danger border-danger/30`).
- [x] Filter controls (search input, severity select, event type select, anomalies-only toggle) have explicit accessible labels (`aria-label` or `<label>`).
- [x] Table exposes Actor, IP, Target Resource, Event Type/Severity badge, Action, and Timestamp clearly on desktop and scrolls cleanly (`overflow-x-auto`) on smaller viewports.

## 4. Backward Compatibility & Regression Safety
- [x] 4-argument `public.log_security_event(TEXT, TEXT, TEXT, JSONB)` signature remains unchanged.
- [x] Existing `lib/admin/__tests__/audit-actions.test.ts`, `lib/security/__tests__/export-governance.test.ts`, and `SecurityAuditControllerTests` continue to pass without modification to their core assertions.
