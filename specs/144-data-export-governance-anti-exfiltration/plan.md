# Implementation Plan: SIAA-144 Data Export Governance & Anti-Exfiltration

**Feature Branch**: `feat/SIAA-144-data-export-governance-anti-exfiltration`
**Jira Ticket**: `SIAA-144`

---

## Architecture & Boundary Mapping

### Layer 1: Spring Boot Backend (`swift-backend`)
1. **Configuration (`application.yml`)**:
   - Add `swift.export.max-rows`, `swift.export.max-date-range-days`, `swift.export.max-exports-per-hour` with environment variable overrides.
2. **Governance & Sanitization Core (`com.swift.common.security`)**:
   - `ExportGovernanceProperties.java` — `@ConfigurationProperties(prefix = "swift.export")`
   - `CsvFormulaSanitizer.java` — OWASP DDE formula-injection neutralizer (`=`, `+`, `-`, `@`, `\t`, `\r` prefixing with `'`) + RFC 4180 quoting.
   - `ExportQuotaExceededException.java` — carries `retryAfterSeconds` -> HTTP `429 Too Many Requests` with `Retry-After` header.
   - `ExportValidationException.java` — carries `errorCode` -> HTTP `400 Bad Request`.
   - `ExportGovernanceService.java` — enforces date-range bounds, row caps, sliding-window per-admin quota (10/hour), extracts client IP & User-Agent, and persists `DATA_EXPORT_COMPLETED` / `DATA_EXPORT_DENIED` to `SecurityAuditService`.
3. **Security & Exception Boundary**:
   - `GlobalExceptionHandler.java` — map `ExportQuotaExceededException` -> `429` + `Retry-After`, `ExportValidationException` -> `400`.
   - `SecurityConfig.java` — in `authenticationEntryPoint` (401) and `accessDeniedHandler` (403), detect export URIs and invoke `ExportGovernanceService.recordHttpExportDenied(...)` so unauthorized export attempts are persisted to `security_audit_logs`.
4. **Export Controllers & Services**:
   - `AnalyticsController.java` — enforce `@PreAuthorize("hasRole('ADMIN')")` on `exportAccountingCsv` and `benchmarkCsv`, validate date-range/row caps & rate quota via `ExportGovernanceService`, cap streamed rows at `maxRows`, emit `X-Export-Row-Cap` / `X-Export-Truncated` headers, and log `DATA_EXPORT_COMPLETED`.
   - `CsvExportServiceImpl.java` — use `CsvFormulaSanitizer` for text cells and enforce `maxRows` cap in `writeCsvToStream` while returning actual row count.
   - `SecurityAuditController.java` & `SecurityAuditServiceImpl.java` — enforce `@PreAuthorize("hasRole('ADMIN')")`, validate date-range & rate quota, cap exported rows at `maxRows`, neutralize CSV formula injection via `CsvFormulaSanitizer`, and log `DATA_EXPORT_COMPLETED`.

### Layer 2: Next.js Frontend & Server Actions (`swift`)
1. **Pure Formula Sanitizer (`lib/security/csv-sanitizer.ts`)**:
   - `neutralizeCsvFormula(value: string): string`
   - `sanitizeCsvTextCell(value: unknown, options?: { alwaysQuote?: boolean }): string`
2. **Server-Side Export Governance (`lib/security/export-governance.ts`)**:
   - `authorizeAdminExport(params)` — re-verifies server session via `getServerSession()` + `memoryCookieJar` fallback for tests; rejects unauthenticated (`401`) or non-admin (`403`); validates `startDate`/`endDate` bounds (`<= 366` days, `start <= end`); enforces sliding-window per-admin quota (`10/hour` -> `429` with `retryAfterSeconds`); extracts IP & User-Agent via `next/headers`; logs `DATA_EXPORT_DENIED` on any failure.
   - `recordAdminExportCompleted(context, details)` — persists `DATA_EXPORT_COMPLETED` to `security_audit_logs` via `logSecurityEventAction`.
   - `resetExportQuotaState()` — test isolation helper.
3. **Export Utilities & Server Actions**:
   - `lib/analytics/export-utils.ts` — update `sanitizeCsvCell` to apply `neutralizeCsvFormula` to string values while preserving numeric formatting; add `maxRows` capping to `generateAccountingCsvString`.
   - `lib/analytics/export.ts` (`exportAccountingCsvAction`) — enforce `authorizeAdminExport`, remove mock fallback on auth/governance denial (return `success: false, statusCode, csvContent: '', rowCount: 0`), cap rows at `maxRows`, and log `DATA_EXPORT_COMPLETED`.
   - `lib/admin/stock-audit-utils.ts` — apply `neutralizeCsvFormula` to text fields (`sku`, `adjustmentType`, `reason`, `userName`) while preserving signed numeric `quantityDelta`.
   - `lib/admin/stock-audit-actions.ts` (`exportStockAdjustmentLogsAction`) — enforce `authorizeAdminExport`, cap rows at `maxRows`, and log `DATA_EXPORT_COMPLETED`.
   - `lib/admin/audit-actions.ts` (`exportSecurityAuditLogsAction`) — enforce `authorizeAdminExport`, apply `neutralizeCsvFormula` to CSV text cells, cap rows at `maxRows`, and log `DATA_EXPORT_COMPLETED`.
4. **UI Wiring (`app/admin/reports/admin-reports-client.tsx`, `components/admin/reports/reports-view-client.tsx`, `components/admin/logs/audit-logs-table.tsx`)**:
   - Route `ReportsViewClient` CSV export through `exportAccountingCsvAction` so client-side clicks never bypass server governance.
   - Display accessible (`role="alert"`) error banners using SWIFT semantic tokens (`bg-danger-light text-danger border-danger/30`) when exports are denied or rate-limited.

---

## Test Plan

1. **Spring Boot (`mvn test`)**:
   - `ExportGovernanceHardeningTests.java`:
     - Non-admin (`CASHIER`, `MECHANIC`, `INVENTORY_CLERK`) and unauthenticated callers receive `403` / `401` on `/api/v1/analytics/accounting-csv`, `/api/v1/analytics/benchmark-csv`, and `/api/v1/admin/audit/security/export`, with `DATA_EXPORT_DENIED` persisted in `security_audit_logs`.
     - Legitimate `ADMIN` CSV export succeeds, neutralizes `=`, `+`, `-`, `@` payloads, caps rows at `maxRows`, and persists `DATA_EXPORT_COMPLETED` with actor, IP, date_range, and row_count.
     - Exceeding `10` exports/hour returns `429 Too Many Requests` with `Retry-After` and persists `DATA_EXPORT_DENIED`.
     - Inverted or `> 366` day date ranges return `400 Bad Request` and persist `DATA_EXPORT_DENIED`.
   - Existing `AnalyticsControllerTests`, `SecurityAuditControllerTests`, `CsvStreamingMemoryBenchmarkTests`, `ApiSecurityHardeningTests` all pass.
2. **Next.js (`npm test`, `npm run typecheck`, `npm run lint`)**:
   - `lib/security/__tests__/export-governance.test.ts`:
     - Formula-injection sanitization (`=CMD(...)`, `+1+1`, `-2+3`, `@SUM(A1)`, leading spaces + `=`, tabs/CR).
     - Unauthenticated (`401`) and non-admin (`CASHIER`, `MECHANIC`, `INVENTORY_CLERK` -> `403`) export attempts denied with zero rows and `DATA_EXPORT_DENIED` audit log.
     - Authenticated `ADMIN` export succeeds, caps rows, sanitizes formulas, and logs `DATA_EXPORT_COMPLETED`.
     - Exceeding `10` exports/hour returns `429` with `retryAfterSeconds` and logs `DATA_EXPORT_DENIED`.
     - Date range `> 366` days or inverted returns `400` and logs `DATA_EXPORT_DENIED`.
   - Update existing export unit tests (`export.test.ts`, `export-dispatcher.test.ts`, `stock-audit-actions.test.ts`, `audit-actions.test.ts`) to provision an authenticated admin test cookie in `beforeEach`.
