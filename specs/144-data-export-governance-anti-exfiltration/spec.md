# Feature Specification: Enforce Data Export Governance, Anti-Exfiltration Quotas & Admin-Only CSV Downloads

**Feature Branch**: `feat/SIAA-144-data-export-governance-anti-exfiltration`
**Jira Ticket**: [SIAA-144](https://the-three-devsketeers.atlassian.net/browse/SIAA-144) (Parent Epic: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136))
**Created**: 2026-12-08
**Status**: Draft

---

## Use Case (Mike Cohn Format)

**As a** Store Owner & Finance Administrator,
**I want to** restrict all bulk data and CSV report exports strictly to authenticated `ADMIN` accounts with row/date caps, rate quotas, formula-injection sanitization, and mandatory audit logging,
**so that** neither external attackers nor non-admin staff can bulk-download business records, customer data, or full accounting ledgers, and every legitimate admin export is fully traceable.

---

## Background & Audit Findings

Executive analytics and accounting CSV export endpoints (`/api/v1/analytics/accounting-csv`, `/api/v1/analytics/benchmark-csv`, `/api/v1/admin/audit/security/export`) and Next.js export Server Actions (`exportAccountingCsvAction`, `exportStockAdjustmentLogsAction`, `exportSecurityAuditLogsAction`) currently lack:
1. Server-side session & `ADMIN` role re-verification on Next.js export Server Actions (which currently return data without verifying the caller's session or role, and fall back to mock data on failure).
2. Forensic audit logging (`DATA_EXPORT_DENIED`) when unauthenticated or non-admin callers (`CASHIER`, `MECHANIC`, `INVENTORY_CLERK`) attempt to invoke export endpoints or Server Actions.
3. Bounded date-range windows (e.g., max 366 days) and max-row export ceilings (default 10,000 rows per export) to prevent bulk exfiltration and DoS.
4. Per-admin sliding-window export rate quotas (default 10 exports/hour per admin) returning HTTP `429 Too Many Requests` on quota breach.
5. OWASP CSV formula-injection (DDE) neutralization for all user-supplied text fields starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.
6. Mandatory `DATA_EXPORT_COMPLETED` forensic audit records persisted to `security_audit_logs` with `actor_id`, `user_email`, `terminal_ip`, `user_agent`, `date_range`, `filters`, and `row_count`.

---

## User Scenarios & Acceptance Criteria (Gherkin)

### User Story 1 — Admin-Only Export Enforcement & Denial Auditing (Priority: P1)

**Scenario 1: Non-admin or unauthenticated bulk export attempt is denied and logged**
- **Given** a user with role `CASHIER`, `MECHANIC`, `INVENTORY_CLERK`, or no session requests an accounting CSV or bulk analytics/audit export,
- **When** the Spring Boot export endpoint (`/api/v1/analytics/accounting-csv`, `/api/v1/analytics/benchmark-csv`, `/api/v1/admin/audit/security/export`) or Next.js export Server Action (`exportAccountingCsvAction`, `exportStockAdjustmentLogsAction`, `exportSecurityAuditLogsAction`) is invoked,
- **Then** access is denied with HTTP `401 Unauthorized` (unauthenticated) or `403 Forbidden` (non-admin), zero data rows are returned, and a `DATA_EXPORT_DENIED` event (severity `security_alert`) is written to `security_audit_logs`.

### User Story 2 — Bounded, Formula-Safe & Audited Admin CSV Exports (Priority: P1)

**Scenario 2: Legitimate Admin CSV export is bounded, sanitized against formula injection, and audited**
- **Given** an authenticated `ADMIN` requests an accounting, stock audit, or security audit CSV export within the allowed date window and rate quota,
- **When** the CSV stream or payload is generated,
- **Then** user-supplied text cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` (including after leading whitespace) are neutralized with a leading single quote (`'`), row count is capped at the configured ceiling (`10,000` rows), and a `DATA_EXPORT_COMPLETED` audit record containing `actor_id`, `terminal_ip`, `user_agent`, `date_range`, `filters`, and `row_count` is persisted to `security_audit_logs`.

### User Story 3 — Anti-Exfiltration Rate Quotas & Date-Range Bounds (Priority: P1)

**Scenario 3: Admin exceeding hourly export quota is throttled with HTTP 429 and audited**
- **Given** an authenticated `ADMIN` has already completed `10` exports within the current rolling 1-hour window,
- **When** the admin initiates an 11th export request,
- **Then** the request is rejected with HTTP `429 Too Many Requests` (with `Retry-After` header in Spring Boot and structured `statusCode: 429` error in Next.js), zero rows are returned, and a `DATA_EXPORT_DENIED` event (`reason: "EXPORT_QUOTA_EXCEEDED"`, severity `security_alert`) is persisted to `security_audit_logs`.

**Scenario 4: Export with inverted or excessive date range is rejected**
- **Given** an authenticated `ADMIN` requests an export where `startDate > endDate` or the span exceeds `366` days,
- **When** the export endpoint or Server Action validates the parameters,
- **Then** the request is rejected with HTTP `400 Bad Request`, zero rows are returned, and a `DATA_EXPORT_DENIED` event is persisted to `security_audit_logs`.

---

## Functional Requirements

- **FR-001**: Enforce `@PreAuthorize("hasRole('ADMIN')")` on all Spring Boot export endpoints (`AnalyticsController.exportAccountingCsv`, `AnalyticsController.benchmarkCsv`, `SecurityAuditController.exportSecurityAuditLogs`) and server-side session + role re-verification on all Next.js export Server Actions (`exportAccountingCsvAction`, `exportStockAdjustmentLogsAction`, `exportSecurityAuditLogsAction`).
- **FR-002**: Neutralize CSV formula injection (DDE) in both Java (`CsvFormulaSanitizer`) and TypeScript (`lib/security/csv-sanitizer.ts`) by prefixing `'` to any text cell whose raw or trimmed value begins with `=`, `+`, `-`, `@`, `\t`, or `\r`, followed by RFC 4180 quoting.
- **FR-003**: Enforce configurable export bounds: default max `10,000` rows per export (`SWIFT_EXPORT_MAX_ROWS`), max `366` days per date range (`SWIFT_EXPORT_MAX_DATE_RANGE_DAYS`), and max `10` exports per hour per admin actor (`SWIFT_EXPORT_MAX_EXPORTS_PER_HOUR`).
- **FR-004**: Return HTTP `429 Too Many Requests` with `Retry-After` header and `ErrorDetails` (`EXPORT_QUOTA_EXCEEDED`) when an admin breaches the hourly rate quota; return HTTP `400 Bad Request` when date-range or explicit row-count bounds are violated.
- **FR-005**: Persist `DATA_EXPORT_COMPLETED` (severity `info`) on every successful export and `DATA_EXPORT_DENIED` (severity `security_alert` for 401/403/429, `warning` for 400 validation failure) to `security_audit_logs` with `actor_id`, `user_email`, `terminal_ip`, `user_agent`, `export_type`, `date_range`, `filters`, and `row_count`.
- **FR-006**: Remove silent mock-data fallback on authorization or governance failure in `exportAccountingCsvAction` so denied callers strictly receive zero rows.
- **FR-007**: Route client-side CSV export buttons (`AdminReportsClient`, `ReportsViewClient`, `AuditLogsTable`, `StockAuditPanel`) through governed Server Actions and surface clear, accessible error feedback (using SWIFT semantic design tokens) if an export is denied or rate-limited.

---

## Business Invariants & Security Constraints

1. **Zero Data Leakage on Denial**: Any `401`, `403`, `400`, or `429` export denial MUST return an empty payload (`csvContent: ""`, `rowCount: 0`) and MUST NOT fall back to mock or cached datasets.
2. **Audit Non-Repudiation**: Audit logging must record both successful exports and denied attempts, including unauthenticated `401` and non-admin `403` hits at the Spring Security filter boundary for export URIs.
3. **Preservation of Service-Level Memory Benchmark**: Direct unit/benchmark calls to `CsvExportService.streamBenchmarkRows(100_000)` remain functional for JVM heap profiling (`CsvStreamingMemoryBenchmarkTests`), while the HTTP endpoint `GET /api/v1/analytics/benchmark-csv` enforces the configured `maxRows` ceiling.
4. **Numeric Column Integrity**: Pure numeric columns (revenue, COGS, net profit, signed integer stock deltas) retain numeric formatting while all user-supplied text fields (category names, product names, customer names, SKUs, reasons, notes, user emails, actions, metadata) are strictly formula-neutralized.
