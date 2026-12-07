# Implementation Tasks: SIAA-144 Data Export Governance & Anti-Exfiltration

**Feature**: `144-data-export-governance-anti-exfiltration`
**Jira Ticket**: `SIAA-144`

---

## Phase 1: Spring Boot Backend Export Governance (`swift-backend`)
- [x] **T001**: Add `swift.export` configuration properties (`max-rows`, `max-date-range-days`, `max-exports-per-hour`) to `swift-backend/src/main/resources/application.yml`.
- [x] **T002**: Create `ExportGovernanceProperties`, `CsvFormulaSanitizer`, `ExportQuotaExceededException`, `ExportValidationException`, and `ExportGovernanceService` under `com.swift.common.security`.
- [x] **T003**: Update `GlobalExceptionHandler` to map `ExportQuotaExceededException` -> HTTP `429` (`Retry-After`) and `ExportValidationException` -> HTTP `400`.
- [x] **T004**: Update `SecurityConfig` `authenticationEntryPoint` and `accessDeniedHandler` to persist `DATA_EXPORT_DENIED` to `security_audit_logs` on export endpoint 401/403 denials.
- [x] **T005**: Harden `AnalyticsController`, `CsvExportService`, and `CsvExportServiceImpl` with `@PreAuthorize("hasRole('ADMIN')")`, date-range/row caps, rate quotas, formula-injection sanitization, and `DATA_EXPORT_COMPLETED` audit logging.
- [x] **T006**: Harden `SecurityAuditController` and `SecurityAuditServiceImpl` with `@PreAuthorize("hasRole('ADMIN')")`, date-range/row caps, rate quotas, formula-injection sanitization, and `DATA_EXPORT_COMPLETED` audit logging.
- [x] **T007**: Write `ExportGovernanceHardeningTests.java` covering 401/403 denial auditing, formula neutralization, row caps, date-range caps, and 429 rate quotas.

## Phase 2: Next.js Export Governance & Sanitization (`swift`)
- [x] **T008**: Create `lib/security/csv-sanitizer.ts` for OWASP CSV formula-injection neutralization.
- [x] **T009**: Create `lib/security/export-governance.ts` for server-side admin session re-verification, date-range/row cap enforcement, sliding-window rate quotas, and `DATA_EXPORT_COMPLETED` / `DATA_EXPORT_DENIED` audit logging.
- [x] **T010**: Update `lib/analytics/export-utils.ts` and `lib/analytics/export.ts` (`exportAccountingCsvAction`) with formula neutralization, row capping, strict fail-closed admin governance, and audit logging.
- [x] **T011**: Update `lib/admin/stock-audit-utils.ts` and `lib/admin/stock-audit-actions.ts` (`exportStockAdjustmentLogsAction`) with formula neutralization, row capping, admin governance, and audit logging.
- [x] **T012**: Update `lib/admin/audit-actions.ts` (`exportSecurityAuditLogsAction`) with formula neutralization, row capping, admin governance, and audit logging.
- [x] **T013**: Update `app/admin/reports/admin-reports-client.tsx`, `components/admin/reports/reports-view-client.tsx`, and `components/admin/logs/audit-logs-table.tsx` to route exports through governed server actions and render accessible error alerts using SWIFT tokens.
- [x] **T014**: Write `lib/security/__tests__/export-governance.test.ts` and update existing export unit tests to set up authenticated admin test sessions.

## Phase 3: Verification, Sync & Delivery
- [x] **T015**: Run Maven test suite (`mvn test`), Node test suite (`npm test`), TypeScript check (`npm run typecheck`), and ESLint (`npm run lint`).
- [x] **T016**: Update `tasks.md` completion markers, commit atomically by layer, push branch, and open Pull Request.
