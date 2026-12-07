# Implementation Plan: Security Audit Trail Immutability & Anomaly Alerting (SIAA-145)

## 1. Architecture & Boundary Mapping

| Layer | Files | Responsibility |
| :--- | :--- | :--- |
| **Database (Supabase)** | `supabase/migrations/20261208020000_security_audit_immutability_and_taxonomy.sql` | Revoke `UPDATE/DELETE/TRUNCATE` from `PUBLIC, anon, authenticated, swift_app`; enforce `BEFORE UPDATE OR DELETE` + `BEFORE TRUNCATE` immutability triggers; enforce ADMIN-only `SELECT` RLS; add `event_type`, `target_resource`, `prev_hash`, `entry_hash` + `BEFORE INSERT` SHA-256 hash-chaining trigger; update `log_security_event` RPC |
| **Next.js Domain & Taxonomy** | `lib/security/audit-taxonomy.ts`, `lib/types/audit.ts`, `lib/contracts/audit.ts` | Canonical 7-event taxonomy, `resolveSecurityEventType`, `resolveTargetResource`, `detectSecurityAnomalies`, extended `SecurityAuditLog` & filter contracts |
| **Next.js Server Actions** | `lib/admin/audit-actions.ts` | Fail-closed `ADMIN`-only guard on `getSecurityAuditLogsAction` (emits `RBAC_DENIED` on 401/403 with zero rows), `eventType` + `anomaliesOnly` filtering, automatic taxonomy & target resource resolution on `logSecurityEventAction` |
| **Next.js Admin UI** | `app/admin/logs/page.tsx`, `components/admin/logs/audit-logs-tab-view.tsx`, `components/admin/logs/audit-logs-table.tsx` | Wire **Security Audit & Anomalies** tab into `/admin/logs`; add Anomaly Alert Banner, Event Type filter, Anomalies-Only toggle, Target Resource column, and semantic SWIFT design token badges |
| **Spring Boot Backend** | `com.swift.common.security.SecurityEventType`, `SecurityAuditLog.java`, `SecurityAuditLogResponse.java`, `LogSecurityEventRequest.java`, `SecurityAuditLogRepository.java`, `SecurityAuditService.java`, `SecurityAuditServiceImpl.java`, `SecurityAuditController.java`, `SecurityConfig.java` | Standardize Java `SecurityEventType` taxonomy, add `eventType`/`targetResource` support & filtering, add `GET /api/v1/admin/audit/security/anomalies`, persist `RBAC_DENIED` from `accessDeniedHandler` |

## 2. Test Plan (TDD)
1. **Next.js Security & Unit Suite** (`lib/security/__tests__/audit-trail-immutability-and-anomalies.test.ts`):
   - Static SQL migration verification (grants, triggers, RLS, SHA-256 hash chain, taxonomy columns).
   - Fail-closed admin-only authorization tests for `getSecurityAuditLogsAction` (401 unauthenticated, 403 cashier/mechanic/inventory_clerk/staff -> zero rows + `RBAC_DENIED` logged).
   - Canonical taxonomy normalization, filtering (`eventType`, `anomaliesOnly`), target resource extraction, and anomaly detection threshold tests.
2. **Spring Boot Integration Suite** (`swift-backend/src/test/java/com/swift/modules/admin/SecurityAuditImmutabilityAndTaxonomyTests.java`):
   - `SecurityEventType` canonical taxonomy mapping & persistence.
   - `GET /api/v1/admin/audit/security?eventType=...&anomaliesOnly=true` filtering.
   - `GET /api/v1/admin/audit/security/anomalies` anomaly aggregation for ADMIN vs `403 Forbidden` + `RBAC_DENIED` audit log for non-admin (`CASHIER`, `MECHANIC`, `INVENTORY_CLERK`).
   - Rejection of unsupported mutation HTTP methods (`PUT`, `PATCH`, `DELETE`) on `/api/v1/admin/audit/security`.
3. **Regression Verification**:
   - Run existing `audit-actions.test.ts`, `export-governance.test.ts`, `rls-policy-hardening.test.ts`, `database-role-tls-hardening.test.ts`, `SecurityAuditControllerTests`, `npm run typecheck`, and `npm run lint`.
