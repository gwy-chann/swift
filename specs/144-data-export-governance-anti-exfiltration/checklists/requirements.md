# Requirements Quality Checklist: SIAA-144 Data Export Governance

**Feature**: `144-data-export-governance-anti-exfiltration`
**Jira Ticket**: `SIAA-144`

---

## 1. Security & Access Control
- [x] Unauthenticated export requests return HTTP `401` (or structured `statusCode: 401`) and zero data rows.
- [x] Non-admin (`CASHIER`, `MECHANIC`, `INVENTORY_CLERK`, `staff`) export requests return HTTP `403` (or structured `statusCode: 403`) and zero data rows.
- [x] Every export endpoint in `AnalyticsController` and `SecurityAuditController` has explicit `@PreAuthorize("hasRole('ADMIN')")`.
- [x] Every export Server Action (`exportAccountingCsvAction`, `exportStockAdjustmentLogsAction`, `exportSecurityAuditLogsAction`) performs server-side session & `ADMIN` role re-verification before querying or formatting data.
- [x] Denied export actions never fall back to mock or cached datasets.

## 2. Anti-Exfiltration Bounds & Rate Quotas
- [x] Export row count is capped at configurable ceiling (`10,000` default).
- [x] Date-range queries are rejected (`400 Bad Request`) if `startDate > endDate` or span exceeds `366` days.
- [x] Per-admin sliding-window rate quota (`10` exports/hour default) returns HTTP `429 Too Many Requests` with `Retry-After` header upon breach.
- [x] `GET /api/v1/analytics/benchmark-csv` enforces the configured `maxRows` cap on HTTP requests while preserving service-level benchmark testing.

## 3. CSV Formula-Injection Neutralization
- [x] Text cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` (including with leading spaces) are prefixed with `'` prior to RFC 4180 quoting.
- [x] Sanitization is applied consistently in Java (`CsvExportServiceImpl`, `SecurityAuditServiceImpl`) and TypeScript (`export-utils.ts`, `stock-audit-utils.ts`, `audit-actions.ts`).
- [x] Pure numeric columns remain cleanly formatted without breaking existing financial/stock CSV contracts.

## 4. Forensic Audit Trail (`security_audit_logs`)
- [x] Successful exports persist `DATA_EXPORT_COMPLETED` (`severity: "info"`) with `actor_id`, `user_email`, `terminal_ip`, `user_agent`, `export_type`, `date_range`, `filters`, and `row_count`.
- [x] Denied exports (401, 403, 400, 429) persist `DATA_EXPORT_DENIED` (`severity: "security_alert"` for 401/403/429, `"warning"` for 400) with actor, IP, user-agent, and denial reason.

## 5. UI, Design Tokens & Accessibility
- [x] Export error/quota alerts in admin report/audit views use SWIFT semantic tokens (`bg-danger-light`, `text-danger`, `border-danger/30`) — zero hardcoded hex/rgb values.
- [x] Error banners include `role="alert"` and `aria-live="assertive"` for WCAG 2.1 AA screen-reader announcement.
- [x] `ReportsViewClient` routes CSV export through `exportAccountingCsvAction` instead of bypassing server governance.
