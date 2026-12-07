# Data Model & Access Control Matrix: SIAA-137

**Jira Ticket**: `SIAA-137` (`[SEC-01]`)
**Date**: 2026-12-08

---

## 1. Authorization Roles (`public.user_role`)

| Role | Active Check | Primary Operational Scope |
|---|---|---|
| `admin` | `profiles.status = 'Active'` | Full operational read/write, executive analytics, all audit ledgers, staff profile management |
| `cashier` | `profiles.status = 'Active'` | Catalog/fitment/labor/pricing read, POS checkout & own transactions, own shifts, customer intake work orders |
| `staff` | `profiles.status = 'Active'` | General shop-floor terminal role (mirrors cashier operational scope) |
| `mechanic` | `profiles.status = 'Active'` | Catalog/fitment/labor/service-bay read, assigned/unassigned work orders read & assigned work order updates, own shifts |
| `inventory_clerk` | `profiles.status = 'Active'` | Catalog/fitment/pricing read, product & stock adjustments, stock adjustment logs, own shifts |
| `anon` (Postgres role) | N/A | **ZERO ACCESS** to `public` schema, tables, sequences, and RPCs |

---

## 2. Private Schema RBAC Helper Functions (`schema: private`)

| Function | Signature | Volatility | Security | Purpose |
|---|---|---|---|---|
| `private.is_service_role()` | `() RETURNS BOOLEAN` | `STABLE` | `SECURITY INVOKER` | Returns `true` iff executing as `service_role` |
| `private.current_user_role()` | `() RETURNS public.user_role` | `STABLE` | `SECURITY DEFINER` | Returns `profiles.role` for `(SELECT auth.uid())` where `status = 'Active'`, else `NULL` |
| `private.has_any_role(...)` | `(allowed_roles public.user_role[]) RETURNS BOOLEAN` | `STABLE` | `SECURITY DEFINER` | Returns `true` iff caller is active and `role = ANY(allowed_roles)` |
| `private.has_permission(...)` | `(perm_key TEXT) RETURNS BOOLEAN` | `STABLE` | `SECURITY DEFINER` | Returns `true` iff caller is active `admin` or has `(permissions ->> perm_key)::boolean = true` |

---

## 3. Complete Table-Level RLS Policy Matrix (16 Tables)

| Table | `anon` | `SELECT` (`authenticated`) | `INSERT` (`authenticated`) | `UPDATE` (`authenticated`) | `DELETE` (`authenticated`) |
|---|---|---|---|---|---|
| `profiles` | **DENY** | Own row OR `admin` | `admin` | `admin` | `admin` |
| `products` | **DENY** | All active staff | `admin`, `inventory_clerk`, `can_adjust_stock` | `admin`, `inventory_clerk`, `can_adjust_stock` | `admin` |
| `motorcycle_models` | **DENY** | All active staff | `admin` | `admin` | `admin` |
| `product_fitments` | **DENY** | All active staff | `admin`, `inventory_clerk` | `admin`, `inventory_clerk` | `admin`, `inventory_clerk` |
| `labor_services` | **DENY** | All active staff | `admin` | `admin` | `admin` |
| `pricing_rules` | **DENY** | `admin`, `staff`, `cashier`, `inventory_clerk`, `can_manage_pricing` | **DENY** (singleton) | `admin`, `can_manage_pricing` | **DENY** |
| `pricing_rules_audit_logs` | **DENY** | `admin` | `admin` | **DENY** (immutable) | **DENY** (immutable) |
| `service_rate_audit_logs` | **DENY** | `admin` | `admin` | **DENY** (immutable) | **DENY** (immutable) |
| `security_audit_logs` | **DENY** | `admin` | Active staff (own `user_id`) | **DENY** (immutable) | **DENY** (immutable) |
| `stock_adjustment_logs` | **DENY** | `admin`, `inventory_clerk`, `can_adjust_stock`, `can_view_reports` | `admin`, `inventory_clerk`, `can_adjust_stock` (own/null `user_id`) | **DENY** (immutable) | **DENY** (immutable) |
| `transactions` | **DENY** | `admin`, `can_view_reports`, OR own `cashier_id` (`cashier`/`staff`) | `admin`, `cashier`, `staff` (own `cashier_id` unless `admin`) | **DENY** (immutable) | **DENY** (immutable) |
| `transaction_items` | **DENY** | `admin`, `can_view_reports`, OR parent transaction owned by caller | `admin`, `cashier`, `staff` (parent transaction owned or `admin`) | **DENY** (immutable) | **DENY** (immutable) |
| `staff_shifts` | **DENY** | Active own `profile_id` OR `admin` | Active own `profile_id` OR `admin` | Active own `profile_id` OR `admin` | `admin` |
| `staff_shift_audit_logs` | **DENY** | Active own `profile_id` OR `admin` | Active own `profile_id` OR `admin` | **DENY** (immutable) | **DENY** (immutable) |
| `service_bays` | **DENY** | `admin`, `mechanic`, `cashier`, `staff` | `admin` | `admin` | `admin` |
| `work_orders` | **DENY** | `admin`, `cashier`, `staff`, OR `mechanic` (assigned or unassigned) | `admin`, `cashier`, `staff` | `admin` OR assigned `mechanic` | `admin` |

---

## 4. Hardened `SECURITY DEFINER` RPC Authorization Matrix

| RPC Function | `PUBLIC`/`anon` | `authenticated` Guard (Inside Function Body) | `service_role` |
|---|---|---|---|
| `public.is_admin()` | **REVOKE** | Active `admin` check for `auth.uid()` | Allowed |
| `public.adjust_product_stock(...)` | **REVOKE** | Active `admin`, `inventory_clerk`, or `can_adjust_stock` | Allowed |
| `public.process_pos_checkout(...)` | **REVOKE** | Active `admin`, `cashier`, or `staff`; non-admin `cashier_id` locked to `auth.uid()` | Allowed |
| `public.get_moto_matcher_matrix(...)` | **REVOKE** | Any active SWIFT role | Allowed |
| `public.get_executive_kpis(...)` | **REVOKE** | Active `admin` or `can_view_reports` | Allowed |
| `public.get_revenue_trend_7d(...)` | **REVOKE** | Active `admin` or `can_view_reports` | Allowed |
| `public.get_category_pnl(...)` | **REVOKE** | Active `admin` or `can_view_reports` | Allowed |
| `public.log_security_event(...)` | **REVOKE** | Any active SWIFT role; `user_id` locked to `auth.uid()` | Allowed |
| `public.clock_in_shift(TEXT, TEXT, UUID)` | **REVOKE** | Active staff; non-admin `profile_id` locked to `auth.uid()` | Allowed |
| `public.clock_out_shift(UUID, TEXT, UUID)` | **REVOKE** | Active staff; must own shift or be `admin` | Allowed |
| `public.toggle_shift_break(UUID, UUID)` | **REVOKE** | Active staff; must own shift or be `admin` | Allowed |
| `public.verify_profile_pin_hash(UUID, TEXT)` | **REVOKE** | **REVOKE** (not granted to `authenticated`) | Allowed |
