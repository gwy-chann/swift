# Data Model: SIAA-144 Data Export Governance & Audit Trail

**Feature**: `144-data-export-governance-anti-exfiltration`

---

## 1. Export Governance Policy Configuration

| Parameter | Spring Boot Property | Env Variable | Default | Description |
|-----------|----------------------|--------------|---------|-------------|
| Max Rows | `swift.export.max-rows` | `SWIFT_EXPORT_MAX_ROWS` | `10000` | Maximum data rows emitted per export |
| Max Date Range (Days) | `swift.export.max-date-range-days` | `SWIFT_EXPORT_MAX_DATE_RANGE_DAYS` | `366` | Maximum inclusive days between `startDate` and `endDate` |
| Max Exports / Hour | `swift.export.max-exports-per-hour` | `SWIFT_EXPORT_MAX_EXPORTS_PER_HOUR` | `10` | Sliding 60-minute export quota per admin actor |

---

## 2. Export Audit Event Schema (`public.security_audit_logs`)

Reuses existing `public.security_audit_logs` table (no breaking schema migration required):

| Column | Type | `DATA_EXPORT_COMPLETED` | `DATA_EXPORT_DENIED` |
|--------|------|-------------------------|----------------------|
| `id` | `UUID` | Generated UUID | Generated UUID |
| `timestamp` | `TIMESTAMPTZ` | UTC now | UTC now |
| `user_id` | `UUID` (nullable) | Admin UUID | Caller UUID or `null` (unauthenticated) |
| `user_email` | `TEXT` | Admin email | Caller email or `"anonymous"` |
| `action` | `TEXT` | `"DATA_EXPORT_COMPLETED"` | `"DATA_EXPORT_DENIED"` |
| `severity` | `TEXT` | `"info"` | `"security_alert"` (401/403/429) or `"warning"` (400) |
| `terminal_ip` | `TEXT` | Client IP (`X-Forwarded-For` / remoteAddr) | Client IP |
| `metadata` | `JSONB` | See `ExportCompletedMetadata` | See `ExportDeniedMetadata` |

### `ExportCompletedMetadata` (JSONB)
```json
{
  "event_type": "DATA_EXPORT_COMPLETED",
  "export_type": "accounting_csv | stock_audit_csv | security_audit_csv | security_audit_json | benchmark_csv",
  "format": "csv | json",
  "actor_id": "uuid-or-null",
  "actor_role": "ADMIN",
  "user_agent": "Mozilla/5.0...",
  "date_range": {
    "period": "daily | weekly | monthly | annual",
    "start_date": "2026-12-01",
    "end_date": "2026-12-08"
  },
  "filters": {},
  "row_count": 42,
  "truncated": false
}
```

### `ExportDeniedMetadata` (JSONB)
```json
{
  "event_type": "DATA_EXPORT_DENIED",
  "export_type": "accounting_csv | stock_audit_csv | security_audit_csv | benchmark_csv",
  "reason": "UNAUTHENTICATED | INSUFFICIENT_ROLE | EXPORT_QUOTA_EXCEEDED | INVALID_EXPORT_DATE_RANGE | EXPORT_DATE_RANGE_EXCEEDED | EXPORT_ROW_CAP_EXCEEDED",
  "status_code": 401,
  "actor_id": "uuid-or-null",
  "actor_role": "CASHIER | MECHANIC | INVENTORY_CLERK | ANONYMOUS | ADMIN",
  "user_agent": "Mozilla/5.0...",
  "endpoint": "/api/v1/analytics/accounting-csv",
  "filters": {}
}
```

---

## 3. Sliding-Window Quota State Machine

```mermaid
stateDiagram-v2
    [*] --> CheckAuth: Export Request
    CheckAuth --> Denied401: No valid session
    CheckAuth --> Denied403: Role != ADMIN
    CheckAuth --> ValidateBounds: Role == ADMIN
    ValidateBounds --> Denied400: startDate > endDate OR span > maxDateRangeDays OR requestedRows > maxRows
    ValidateBounds --> CheckQuota: Bounds valid
    CheckQuota --> Denied429: count(timestamps in last 3600s) >= maxExportsPerHour
    CheckQuota --> GenerateExport: Within quota (record timestamp)
    GenerateExport --> Completed200: Cap rows <= maxRows + neutralize formulas + log DATA_EXPORT_COMPLETED
    Denied401 --> [*]: Log DATA_EXPORT_DENIED (security_alert)
    Denied403 --> [*]: Log DATA_EXPORT_DENIED (security_alert)
    Denied400 --> [*]: Log DATA_EXPORT_DENIED (warning)
    Denied429 --> [*]: Log DATA_EXPORT_DENIED (security_alert) + Retry-After
    Completed200 --> [*]: Return CSV/JSON
```
