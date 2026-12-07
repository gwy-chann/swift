# Implementation Tasks: SIAA-145 (`[SEC-09]`)

**Feature**: Make Security Audit Trail Append-Only, Tamper-Evident & Add Anomaly Alerting
**Branch**: `feat/SIAA-145-audit-trail-immutability-anomaly-alerting`

---

## Phase 1: Database Migration (Append-Only Immutability, Tamper-Evident Hash Chain & Taxonomy)
- [ ] **T001**: Create `supabase/migrations/20261208020000_security_audit_immutability_and_taxonomy.sql` revoking `UPDATE, DELETE, TRUNCATE` from `PUBLIC, anon, authenticated, swift_app`, enforcing `BEFORE UPDATE OR DELETE` + `BEFORE TRUNCATE` triggers, enforcing strict `ADMIN`-only `SELECT` RLS, adding `event_type`, `target_resource`, `prev_hash`, `entry_hash` + `BEFORE INSERT` SHA-256 hash-chaining trigger, and updating `public.log_security_event` RPC.

## Phase 2: Next.js Canonical Taxonomy, Anomaly Detection & Hardened Audit Actions
- [ ] **T002**: Create `lib/security/audit-taxonomy.ts` with canonical 7-event taxonomy (`AUTH_FAILURE`, `BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, `ADMIN_ELEVATION`, `ROLE_CHANGED`, `DATA_EXPORT_COMPLETED`, `DATA_EXPORT_DENIED`), `resolveSecurityEventType`, `resolveTargetResource`, and `detectSecurityAnomalies`.
- [ ] **T003**: Extend `lib/types/audit.ts` and `lib/contracts/audit.ts` with `eventType`, `targetResource`, `entryHash`, `anomaliesOnly`, and `statusCode` support.
- [ ] **T004**: Harden `lib/admin/audit-actions.ts` so `getSecurityAuditLogsAction` enforces fail-closed `ADMIN`-only access (emitting `RBAC_DENIED` on 401/403 with zero rows), supports `eventType` and `anomaliesOnly` filtering, and `logSecurityEventAction` populates canonical `eventType` and `targetResource`.
- [ ] **T005**: Write comprehensive TDD test suite `lib/security/__tests__/audit-trail-immutability-and-anomalies.test.ts` covering migration immutability/RLS/hash-chain invariants, admin-only fail-closed reads, taxonomy normalization, and anomaly detection.

## Phase 3: Spring Boot Standardized Taxonomy, RBAC_DENIED Logging & Anomaly Endpoint
- [ ] **T006**: Create `swift-backend/src/main/java/com/swift/common/security/SecurityEventType.java` enum mirroring the 7 canonical event types (+ `GENERAL`).
- [ ] **T007**: Update `SecurityAuditLog`, `LogSecurityEventRequest`, `SecurityAuditLogResponse`, `SecurityAuditLogRepository`, `SecurityAuditService`, `SecurityAuditServiceImpl`, and `SecurityAuditController` to support `eventType`, `targetResource`, `anomaliesOnly`, and `GET /api/v1/admin/audit/security/anomalies`.
- [ ] **T008**: Wire `SecurityConfig.accessDeniedHandler` to persist `RBAC_DENIED` events to `SecurityAuditService` for non-export HTTP 403 denials.
- [ ] **T009**: Write Spring Boot integration tests `swift-backend/src/test/java/com/swift/modules/admin/SecurityAuditImmutabilityAndTaxonomyTests.java`.

## Phase 4: Admin Security Audit Log UI & Anomaly Alerting
- [ ] **T010**: Enhance `components/admin/logs/audit-logs-table.tsx` with the High-Severity Anomaly Alert Banner, Event Type filter, Anomalies-Only toggle, Target Resource column, and SWIFT design token badges (zero hardcoded colors).
- [ ] **T011**: Wire the **Security Audit & Anomalies** tab into `components/admin/logs/audit-logs-tab-view.tsx` and `app/admin/logs/page.tsx`.

## Phase 5: Verification, Atomic Commits & PR Delivery
- [ ] **T012**: Run full verification (`npm run typecheck`, `npm run lint`, Node security/audit tests, Maven backend tests).
- [ ] **T013**: Create atomic layer-by-layer git commits with `[SIAA-145]` traceability, sync Graphify if available, push branch, and open Pull Request.
