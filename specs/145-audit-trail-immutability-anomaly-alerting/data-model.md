# Data Model: Security Audit Trail Immutability & Anomaly Alerting (SIAA-145)

## 1. Database Schema (`public.security_audit_logs`)

### Columns Added in `20261208020000_security_audit_immutability_and_taxonomy.sql`

| Column | Type | Nullable | Default | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `event_type` | `TEXT` | `YES` (backfilled/derived) | `'GENERAL'` | Canonical security taxonomy code (`AUTH_FAILURE`, `BRUTE_FORCE_LOCKOUT`, `RBAC_DENIED`, `ADMIN_ELEVATION`, `ROLE_CHANGED`, `DATA_EXPORT_COMPLETED`, `DATA_EXPORT_DENIED`, or `GENERAL`) |
| `target_resource` | `TEXT` | `YES` | `NULL` | Protected URI, export type, SKU, or user account targeted by the event |
| `prev_hash` | `TEXT` | `YES` | `NULL` | `entry_hash` of the preceding audit log row (or `'GENESIS'` for the first chained entry) |
| `entry_hash` | `TEXT` | `YES` | `NULL` | Deterministic SHA-256 hex digest computed by `BEFORE INSERT` trigger |

### Indexes
- `idx_security_audit_logs_event_type` ON `public.security_audit_logs(event_type)`
- `idx_security_audit_logs_severity_created_at` ON `public.security_audit_logs(severity, created_at DESC)`

### Triggers
1. `trigger_prevent_security_audit_log_tampering` — `BEFORE UPDATE OR DELETE ON public.security_audit_logs FOR EACH ROW` -> raises `integrity_constraint_violation`.
2. `trigger_prevent_security_audit_log_truncate` — `BEFORE TRUNCATE ON public.security_audit_logs FOR EACH STATEMENT` -> raises `integrity_constraint_violation`.
3. `trigger_chain_security_audit_log_hash` — `BEFORE INSERT ON public.security_audit_logs FOR EACH ROW` -> populates `event_type` (if null), `target_resource` (if null, derived from `metadata`), `prev_hash`, and `entry_hash` via native PostgreSQL `encode(sha256(...), 'hex')`.

### Grants & RLS
- `REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.security_audit_logs FROM PUBLIC, anon, authenticated, swift_app;`
- `ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;`
- `security_audit_logs_select_admin`: `FOR SELECT TO authenticated USING ((SELECT private.has_any_role(ARRAY['admin']::public.user_role[])));`

---

## 2. Canonical Event Taxonomy (`SecurityEventType`)

| Event Type | Default Severity | High-Severity Anomaly? | Example Trigger |
| :--- | :--- | :--- | :--- |
| `AUTH_FAILURE` | `warning` | No (escalates to lockout) | Invalid password/PIN login attempt |
| `BRUTE_FORCE_LOCKOUT` | `security_alert` | **Yes** | 6th consecutive failed auth/PIN attempt |
| `RBAC_DENIED` | `security_alert` | **Yes** | Non-admin access to admin route/action/API |
| `ADMIN_ELEVATION` | `warning` | No | Master Admin PIN elevation attempt/success |
| `ROLE_CHANGED` | `warning` | No | Staff role or RBAC permission update |
| `DATA_EXPORT_COMPLETED` | `info` | No | Authorized Admin CSV/JSON export |
| `DATA_EXPORT_DENIED` | `security_alert` | **Yes** | Unauthorized, quota-exceeded, or invalid export |
| `GENERAL` | `info` | No | Legacy or operational audit events |

---

## 3. Anomaly Summary DTO (`SecurityAnomalyAlert`)

```ts
export interface SecurityAnomalyAlert {
  eventType: 'BRUTE_FORCE_LOCKOUT' | 'RBAC_DENIED' | 'DATA_EXPORT_DENIED';
  count: number;
  severity: 'security_alert';
  threshold: number;
  latestTimestamp: string;
  actors: string[];
  terminalIps: string[];
  targetResources: string[];
  summary: string;
}
```
