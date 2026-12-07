# Data Model & Security Posture: SIAA-138 (`[SEC-02]`)

## 1. PostgreSQL Role Model

```mermaid
erDiagram
    PG_ROLE ||--o{ TABLE_GRANT : receives
    PG_ROLE ||--o{ RPC_GRANT : executes
    PG_ROLE ||--o{ SESSION_GUARD : enforces

    PG_ROLE {
        string role_name PK "swift_app | swift_migrator | swift_backup"
        boolean can_login
        boolean is_superuser "ALWAYS false"
        boolean bypass_rls "ALWAYS false"
        boolean create_db "ALWAYS false"
        boolean create_role "ALWAYS false"
        boolean replication "ALWAYS false"
    }

    TABLE_GRANT {
        string schema_name "public"
        string table_name
        string privileges "SELECT,INSERT,UPDATE | SELECT,INSERT"
    }

    RPC_GRANT {
        string signature
        boolean allowed_for_swift_app
    }

    SESSION_GUARD {
        string statement_timeout "15s"
        string idle_in_transaction_session_timeout "30s"
        string lock_timeout "5s"
    }
```

## 2. Table Privilege Matrix for `swift_app`

| Table (`public.*`) | Category | `SELECT` | `INSERT` | `UPDATE` | `DELETE` | `TRUNCATE` | `DDL` |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `profiles` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `products` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `motorcycle_models` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `product_fitments` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `labor_services` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `pricing_rules` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `staff_shifts` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `service_bays` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `work_orders` | Mutable Domain | Yes | Yes | Yes | No | No | No |
| `transactions` | Append-Only Ledger | Yes | Yes | No | No | No | No |
| `transaction_items` | Append-Only Ledger | Yes | Yes | No | No | No | No |
| `security_audit_logs` | Append-Only Audit | Yes | Yes | No | No | No | No |
| `stock_adjustment_logs` | Append-Only Audit | Yes | Yes | No | No | No | No |
| `pricing_rules_audit_logs` | Append-Only Audit | Yes | Yes | No | No | No | No |
| `service_rate_audit_logs` | Append-Only Audit | Yes | Yes | No | No | No | No |
| `staff_shift_audit_logs` | Append-Only Audit | Yes | Yes | No | No | No | No |

## 3. Approved RPCs for `swift_app` (`GRANT EXECUTE`)

1. `public.is_admin()`
2. `public.adjust_product_stock(TEXT, TEXT, INTEGER, TEXT, TEXT)`
3. `public.process_pos_checkout(JSONB, JSONB)`
4. `public.get_moto_matcher_matrix(UUID, TEXT, TEXT)`
5. `public.get_executive_kpis(DATE)`
6. `public.get_revenue_trend_7d(DATE)`
7. `public.get_category_pnl(TIMESTAMPTZ, TIMESTAMPTZ)`
8. `public.log_security_event(TEXT, TEXT, TEXT, JSONB)`
9. `public.clock_in_shift(TEXT, TEXT, UUID)`
10. `public.clock_out_shift(UUID, TEXT, UUID)`
11. `public.toggle_shift_break(UUID, UUID)`

**Explicitly Denied to `swift_app`**:
- `public.verify_profile_pin_hash(UUID, TEXT)` (restricted to `service_role` only)
- All functions in `private.*`, `auth.*`, `storage.*`
- Server-side file/program functions: `pg_read_file`, `pg_read_binary_file`, `pg_ls_dir`, `pg_stat_file`, `COPY ... TO PROGRAM`

## 4. Network & Transport Security Model (Production)

```mermaid
flowchart LR
    Internet((Public Client)) -->|HTTPS 443 / HTTP 80| GW[strangler-gateway\nNginx Reverse Proxy]
    GW -->|swift-internal\ninternal: true\nport 8080| BE[swift-backend\nSpring Boot\nswift_app role]
    BE -->|swift-internal\nTLS 1.2+ sslmode=require\nport 5432| PG[(PostgreSQL 17\nhostnossl reject\nscram-sha-256)]
    Internet -.->|BLOCKED: no host port| BE
    Internet -.->|BLOCKED: no host port + pg_hba| PG
```
