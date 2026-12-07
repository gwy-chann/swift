# Technical Research: Revoke Anonymous Supabase Access & Role-Scoped RLS

**Jira Ticket**: `SIAA-137` (`[SEC-01]`)
**Date**: 2026-12-08

---

## 1. Codebase & Migration Audit Summary

### 1.1 Public Schema Inventory (16 Tables, 0 Views, 0 Sequences)
All 16 tables in `public` already have `ENABLE ROW LEVEL SECURITY`, but nearly all contain legacy `anon` grants or permissive `USING (true)` policies:

| Table | Legacy Exposure | Target Access Model |
|---|---|---|
| `profiles` | `anon` SELECT; self-UPDATE allows role/status escalation | `authenticated`: own row SELECT or `admin`; writes `admin` only |
| `products` | `PUBLIC` SELECT `USING (true)` | `authenticated`: active staff SELECT; `admin`/`inventory_clerk`/`can_adjust_stock` write; `admin` delete |
| `motorcycle_models` | `PUBLIC` SELECT `USING (true)` | `authenticated`: active staff SELECT; `admin` write |
| `product_fitments` | `PUBLIC` SELECT `USING (true)` | `authenticated`: active staff SELECT; `admin`/`inventory_clerk` write |
| `labor_services` | `PUBLIC` SELECT `USING (true)` | `authenticated`: active staff SELECT; `admin` write |
| `pricing_rules` | `anon, authenticated` SELECT `USING (true)` | `authenticated`: `admin`/`staff`/`cashier`/`inventory_clerk` SELECT; `admin`/`can_manage_pricing` UPDATE |
| `pricing_rules_audit_logs` | `authenticated` SELECT `USING (true)` | **Admin-only** SELECT & INSERT |
| `service_rate_audit_logs` | `authenticated` SELECT `USING (true)` | **Admin-only** SELECT & INSERT |
| `security_audit_logs` | `authenticated` SELECT `USING (true)` | **Admin-only** SELECT; active user self-attributed INSERT |
| `stock_adjustment_logs` | `anon` & `authenticated` SELECT/INSERT `USING (true)` | `admin`/`inventory_clerk`/`can_adjust_stock`/`can_view_reports` SELECT; `admin`/`inventory_clerk`/`can_adjust_stock` INSERT |
| `transactions` | `PUBLIC` SELECT/INSERT `USING (true)` | `admin`/`can_view_reports` SELECT all; `cashier`/`staff` SELECT own (`cashier_id = auth.uid()`); `admin`/`cashier`/`staff` INSERT |
| `transaction_items` | `PUBLIC` SELECT/INSERT `USING (true)` | Mirrors parent `transactions` visibility & write scope |
| `staff_shifts` | No `anon` revoke | Active user own shifts or `admin` |
| `staff_shift_audit_logs` | Clean RLS, no `anon` revoke | Active user own shift audit logs or `admin` |
| `service_bays` | `anon` SELECT; `authenticated` SELECT `USING (true)` | `admin`/`mechanic`/`cashier`/`staff` SELECT; `admin` write |
| `work_orders` | `anon` SELECT; `authenticated` SELECT `USING (true)` | `admin` all; `mechanic` assigned/unassigned queue; `cashier`/`staff` operational; `admin`/`mechanic` (assigned) UPDATE |

### 1.2 Client & Server Caller Audit
- **Browser client (`lib/supabase/client.ts`)**: ZERO direct `.from(...)` or `.rpc(...)` queries exist in any React component or hook. All 10 browser usages are Supabase Realtime `.channel(...)` subscriptions/broadcasts.
- **Server Actions (`lib/supabase/server.ts`)**:
  - Cookie-based SSR `createClient()` executes as the signed-in user's `authenticated` JWT.
  - `createAdminClient()` executes as `service_role` (bypassing RLS) for server-verified kiosk PIN checks (`verify_profile_pin_hash`), workshop dispatch, and admin provisioning.
  - **Architectural decision**: Because `createAdminClient()` is used by trusted server-side kiosk actions, `SECURITY DEFINER` RPCs MUST check `private.is_service_role()` as an explicit trusted server path, while strictly requiring `auth.uid() IS NOT NULL` + active role verification for all `authenticated` callers and completely revoking `EXECUTE` from `PUBLIC` and `anon`.

### 1.3 Why `public.profiles` Instead of `auth.jwt()->'user_metadata'`
- Per Supabase security best practices, `raw_user_meta_data` is user-editable and MUST NEVER be trusted for authorization.
- `auth.users.raw_app_meta_data` is currently not populated with SWIFT roles (`admin`, `staff`, `cashier`, `mechanic`, `inventory_clerk`).
- `public.profiles` is the single source of truth for `role`, `status` (`'Active'` / `'Inactive'`), and granular `permissions` JSONB.
- Placing `SECURITY DEFINER` RBAC helpers inside a non-exposed `private` schema (not listed in `supabase/config.toml` `[api].schemas`) prevents infinite RLS recursion on `public.profiles`, blocks direct RPC invocation via PostgREST, and evaluates in a single indexed PK lookup cached per statement via `(SELECT private.has_any_role(...))`.

### 1.4 PostgREST OpenAPI Introspection & `max_rows`
- Setting `[api].max_rows = 200` in `supabase/config.toml` caps maximum rows returned by any single PostgREST request (down from `1000`), mitigating bulk extraction.
- Removing `graphql_public` from `[api].schemas` leaves only `["public"]`.
- Revoking `USAGE ON SCHEMA public FROM anon` causes PostgREST's OpenAPI generator (`follow-privileges` mode) to return an empty schema for anonymous callers. Additionally, setting `ALTER ROLE authenticator SET pgrst.openapi_mode = 'disabled'` (guarded in a `DO` block for compatibility across local and hosted Supabase) disables OpenAPI introspection globally.
