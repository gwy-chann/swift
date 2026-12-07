# Feature Specification: Revoke Anonymous Supabase Database Access & Enforce Strict Role-Scoped RLS Policies

**Feature Branch**: `feat/SIAA-137-revoke-anon-rls-hardening`
**Jira Ticket**: [SIAA-137](https://the-three-devsketeers.atlassian.net/browse/SIAA-137) (`[SEC-01]`)
**Parent Epic**: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136) — *Application, Database & Infrastructure Security Hardening (Zero-Exfiltration Defense-in-Depth)*
**Status**: In Progress
**Date**: 2026-12-08

---

## 1. User Story (Mike Cohn Format)

**As a** Store Owner & System Administrator,
**I want to** revoke all anonymous (`anon`) Supabase table, sequence, schema, and RPC privileges and enforce strict role-scoped Row-Level Security (RLS) policies on every `public` table,
**so that** no unauthenticated person with the client-side `NEXT_PUBLIC_SUPABASE_ANON_KEY` can query, dump, or download our database (sales, customer phone numbers, staff profiles, inventory, audit logs) or invoke mutating/analytics RPCs, and authenticated staff can only access rows authorized for their active role.

---

## 2. Background & Audit Findings

An exhaustive audit of all 34 existing migrations in `supabase/migrations/` uncovered critical exposure vectors:

1. **Unrestricted `anon` Table Grants & Permissive `USING (true)` Policies**:
   - `products`, `motorcycle_models`, `product_fitments`, `labor_services`, `transactions`, `transaction_items` grant `SELECT` (and `INSERT` on `transactions`/`transaction_items`) to `anon` with `FOR SELECT USING (true)` policies targeting `PUBLIC`.
   - `stock_adjustment_logs` grants `SELECT, INSERT` to `anon` with explicit `TO anon USING (true)` / `WITH CHECK (true)` policies.
   - `profiles`, `pricing_rules`, `service_bays`, `work_orders` grant `SELECT` to `anon`; `pricing_rules` has `TO authenticated, anon USING (true)`.
   - `security_audit_logs`, `pricing_rules_audit_logs`, `service_rate_audit_logs`, `staff_shifts` never revoked `anon` default privileges.
2. **Overly Broad `authenticated` Policies**:
   - `security_audit_logs`, `pricing_rules_audit_logs`, and `service_rate_audit_logs` allow *any* `authenticated` user (`cashier`, `mechanic`, `inventory_clerk`) to read all forensic and pricing audit records via `USING (true)`.
   - `profiles` allows `"Users can update own profile"` without column restrictions, enabling self-escalation of `role`, `status`, or `permissions`.
3. **Unauthenticated & Unchecked `SECURITY DEFINER` RPCs**:
   - `adjust_product_stock`, `process_pos_checkout`, `get_moto_matcher_matrix`, and the 3-arg/2-arg `clock_in_shift`, `clock_out_shift`, `toggle_shift_break` overloads explicitly `GRANT EXECUTE TO anon`.
   - `get_executive_kpis`, `get_revenue_trend_7d`, `get_category_pnl`, and `log_security_event` never revoked `EXECUTE` from `PUBLIC` (which `anon` inherits) and perform zero role checks inside their `SECURITY DEFINER` bodies.
   - `clock_out_shift` and `toggle_shift_break` skip ownership checks if both `auth.uid()` and `p_profile_id` are `NULL`.
4. **PostgREST Configuration Exposure**:
   - `supabase/config.toml` sets `[api].max_rows = 1000`, allowing large bulk dumps per request.
   - Anonymous PostgREST OpenAPI schema introspection is not disabled.

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1: Anonymous PostgREST database download is completely blocked
- **Given** an unauthenticated caller possesses only the public `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
- **When** the caller sends `GET`/`POST`/`PATCH`/`DELETE` requests to `/rest/v1/<table>` (JSON or `Accept: text/csv`) or `/rest/v1/rpc/<fn>` for any table or mutating/analytics RPC in the `public` schema,
- **Then** PostgreSQL/PostgREST denies access with HTTP `401`/`403` (`permission denied`) or returns `0` rows, and zero database records or schema details are leaked.

### Scenario 2: Authenticated staff can only read/write rows permitted by their role
- **Given** an authenticated user holds a valid Supabase JWT with role `cashier`, `mechanic`, or `inventory_clerk` (and `status = 'Active'`),
- **When** they attempt to query admin-only tables (`security_audit_logs`, `pricing_rules_audit_logs`, `service_rate_audit_logs`, other staff profiles' PII/PIN hashes) or execute admin-only analytics RPCs (`get_executive_kpis`, `get_revenue_trend_7d`, `get_category_pnl`) via PostgREST,
- **Then** RLS and RPC guards restrict visibility strictly to their own profile and role-authorized operational data, returning `0` unauthorized rows or raising `42501` (`UNAUTHORIZED`).

### Scenario 3: Inactive accounts are immediately denied database access
- **Given** an authenticated user still holds a non-expired JWT whose `public.profiles.status` has been set to `'Inactive'`,
- **When** they attempt to query any role-scoped table or invoke any hardened RPC,
- **Then** the private RBAC helper functions return `false`/`NULL`, denying access with `0` rows or `42501` (`UNAUTHORIZED`).

### Scenario 4: PostgREST bulk extraction and anonymous OpenAPI introspection are hardened
- **Given** the Supabase Data API configuration in `supabase/config.toml` and PostgreSQL role settings,
- **When** PostgREST serves requests,
- **Then** `max_rows` is capped at `200` rows per request (within the `100–500` requirement) and anonymous OpenAPI schema introspection exposes zero `public` tables or RPCs.

---

## 4. Functional Requirements

- **FR-01**: Revoke `ALL` privileges on all tables, sequences, and functions in schema `public` from `PUBLIC` and `anon`, and revoke `USAGE` on schema `public` from `anon`.
- **FR-02**: Configure `ALTER DEFAULT PRIVILEGES IN SCHEMA public` to revoke default table, sequence, and function grants from `PUBLIC` and `anon` for all future migrations.
- **FR-03**: Create non-exposed `private` schema RBAC helper functions (`private.current_user_role()`, `private.has_any_role(public.user_role[])`, `private.has_permission(TEXT)`, `private.is_service_role()`) using `SECURITY DEFINER`, `STABLE`, `SET search_path = ''`, verifying `status = 'Active'`.
- **FR-04**: Replace every `USING (true)` / `TO PUBLIC` / `TO anon` RLS policy across all 16 `public` tables with explicit `TO authenticated` role-scoped policies using `(SELECT private.has_any_role(...))` InitPlan wrapping.
- **FR-05**: Eliminate self-privilege-escalation on `public.profiles` by removing the unrestricted `"Users can update own profile"` policy and restricting profile writes to `admin` and `service_role`.
- **FR-06**: Harden all `SECURITY DEFINER` RPCs (`adjust_product_stock`, `process_pos_checkout`, `get_moto_matcher_matrix`, `get_executive_kpis`, `get_revenue_trend_7d`, `get_category_pnl`, `log_security_event`, `clock_in_shift`, `clock_out_shift`, `toggle_shift_break`) with explicit caller authentication + role/permission checks, and revoke `EXECUTE` from `PUBLIC` and `anon`.
- **FR-07**: Remove obsolete unguarded shift-punch overloads (`clock_in_shift(TEXT, TEXT)`, `clock_out_shift(UUID, TEXT)`, `toggle_shift_break(UUID)`) so only the hardened canonical signatures remain.
- **FR-08**: Update `supabase/config.toml` to cap `[api].max_rows = 200` and remove unused `graphql_public` from exposed schemas; disable PostgREST OpenAPI introspection for unauthenticated callers.
- **FR-09**: Provide automated contract & migration verification tests under `lib/security/__tests__/rls-policy-hardening.test.ts` validating every table, policy, RPC grant/guard, and `config.toml` invariant.

---

## 5. Non-Functional Requirements & Invariants

- **NFR-01 (Zero Regressions)**: Existing server-side Server Actions using `createAdminClient()` (`service_role`) for kiosk PIN verification, workshop dispatch, and admin provisioning MUST continue functioning identically.
- **NFR-02 (RLS Performance)**: All RLS predicates calling `auth.uid()` or `private.*` helpers MUST wrap them in `(SELECT ...)` subqueries so PostgreSQL caches them as InitPlans instead of evaluating per row.
- **NFR-03 (Append-Only Audit Immutability)**: Existing `REVOKE UPDATE, DELETE, TRUNCATE` protections on audit tables (`stock_adjustment_logs`, `pricing_rules_audit_logs`, `security_audit_logs`, `service_rate_audit_logs`, `staff_shift_audit_logs`, `transactions`, `transaction_items`) MUST be preserved.
- **NFR-04 (No `user_metadata` in RLS)**: RLS policies MUST NOT trust `auth.jwt()->'user_metadata'`; all role checks MUST resolve against `public.profiles` (`role`, `status`, `permissions`).
