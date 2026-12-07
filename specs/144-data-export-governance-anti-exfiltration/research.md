# Technical Research: SIAA-144 Data Export Governance & Anti-Exfiltration

**Feature**: `144-data-export-governance-anti-exfiltration`
**Date**: 2026-12-08

---

## 1. Existing Export Surface Inventory

### Spring Boot Backend (`swift-backend`)
1. `AnalyticsController`:
   - `GET /api/v1/analytics/accounting-csv` — streams RFC 4180 CSV via `CsvExportServiceImpl`. Currently lacks date-range cap, row ceiling, per-admin rate quota, CSV formula-injection neutralization, and `DATA_EXPORT_COMPLETED` / `DATA_EXPORT_DENIED` audit logging.
   - `GET /api/v1/analytics/benchmark-csv` — streams arbitrary `rows` (default `100000`) with no cap, quota, or audit log.
2. `SecurityAuditController`:
   - `GET /api/v1/admin/audit/security/export` — exports CSV/JSON of `security_audit_logs`. Currently lacks row cap, date-range cap, rate quota, CSV formula-injection neutralization (`escapeCsv` only escapes quotes/commas/newlines), and export audit logging.
3. `SecurityConfig`:
   - Already enforces `hasRole("ADMIN")` on `/api/v1/analytics/**` and `/api/v1/admin/**`.
   - `authenticationEntryPoint` (401) and `accessDeniedHandler` (403) currently log to SLF4J only — they do NOT persist `DATA_EXPORT_DENIED` to `security_audit_logs` when an export URI is requested by an unauthenticated or non-admin actor.

### Next.js Frontend & Server Actions (`swift`)
1. `lib/analytics/export.ts` (`exportAccountingCsvAction`):
   - No session or `ADMIN` role verification.
   - Falls back to `getMockPnlByPeriod(period)` on any error, which would leak data if not short-circuited on auth/quota denial.
   - No date-range cap, row ceiling, rate quota, or audit logging.
2. `lib/analytics/export-utils.ts` (`sanitizeCsvCell`, `generateAccountingCsvString`):
   - RFC 4180 quoting only; does NOT neutralize formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
3. `lib/admin/stock-audit-actions.ts` (`exportStockAdjustmentLogsAction`) & `lib/admin/stock-audit-utils.ts` (`generateAuditCsv`):
   - No session or `ADMIN` role verification, no rate quota, no date-range cap, no formula-injection neutralization on text fields (`sku`, `adjustmentType`, `reason`, `userName`), no audit logging.
4. `lib/admin/audit-actions.ts` (`exportSecurityAuditLogsAction`):
   - No session or `ADMIN` role verification, no rate quota, no date-range cap, no formula-injection neutralization on text fields, no audit logging.
5. Client components:
   - `app/admin/reports/admin-reports-client.tsx` calls `exportAccountingCsvAction` but does not surface denial/quota errors to the user.
   - `components/admin/reports/reports-view-client.tsx` generates CSV client-side directly via `generateAccountingCsvString(data)` instead of calling `exportAccountingCsvAction` (bypassing server-side auth, quota, and audit trail!).
   - `components/admin/logs/audit-logs-table.tsx` swallows errors from `exportSecurityAuditLogsAction`.

---

## 2. Architecture & Design Decisions

### Decision 1: Centralized Export Governance Service (Backend & Frontend Parity)
- **Spring Boot**: Introduce `com.swift.common.security.ExportGovernanceProperties`, `ExportGovernanceService`, `CsvFormulaSanitizer`, `ExportQuotaExceededException` (HTTP 429), and `ExportValidationException` (HTTP 400).
- **Next.js**: Introduce `lib/security/csv-sanitizer.ts` (pure, isomorphic formula-injection sanitizer) and `lib/security/export-governance.ts` (server-side session re-verification, sliding-window rate limiter, date-range & row-cap validation, and `security_audit_logs` recorder).
- **Rationale**: Single source of truth for caps, quotas, sanitization rules, and audit event payloads across all export endpoints and actions.

### Decision 2: Export Denial Auditing at Spring Security Boundary
- Enhance `SecurityConfig` `authenticationEntryPoint` and `accessDeniedHandler` to detect export URIs (`/api/v1/analytics/accounting-csv`, `/api/v1/analytics/benchmark-csv`, `/api/v1/admin/audit/security/export`, or any URI containing `/export` or `-csv`) and invoke `ExportGovernanceService.recordExportDenied(...)` so 401 and 403 denials are guaranteed to persist `DATA_EXPORT_DENIED` in `security_audit_logs` even before reaching controllers.

### Decision 3: Sliding-Window Rate Limiter
- Use a thread-safe in-memory per-actor `Deque<Instant>` (Java `ConcurrentHashMap`) and `Map<string, number[]>` (TypeScript) sliding 1-hour window keyed by `actorId` (or `userEmail` fallback).
- Expose `resetQuotaState()` / `reset()` exclusively for deterministic test isolation.
- Compute exact `Retry-After` seconds from the oldest timestamp in the active 1-hour window.

### Decision 4: OWASP CSV Formula-Injection Sanitization
- Check if a text string (or its leading-whitespace-trimmed form) starts with `=`, `+`, `-`, `@`, `\t`, or `\r`.
- If so, prefix with a single quote `'` before applying RFC 4180 double-quote escaping.
- Apply to all text columns across accounting CSV, stock audit CSV, and security audit CSV. Keep numeric columns formatted as numbers so financial spreadsheets and existing unit tests (`stock-audit-utils.test.ts`, `export-dispatcher.test.ts`) remain intact.
