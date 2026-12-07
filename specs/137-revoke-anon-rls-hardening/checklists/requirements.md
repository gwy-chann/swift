# Requirements Quality Checklist: SIAA-137 (`[SEC-01]`)

**Feature**: Revoke Anonymous Supabase Database Access & Enforce Strict Role-Scoped RLS Policies
**Date**: 2026-12-08

---

## 1. Completeness & Coverage
- [x] All 16 `public` tables identified in the migration audit are explicitly covered by privilege revokes and role-scoped RLS policies.
- [x] All 15 non-trigger RPC signatures (including legacy 2-arg/1-arg shift punch overloads) are accounted for.
- [x] `ALTER DEFAULT PRIVILEGES` is included so future tables/sequences/functions cannot accidentally inherit `anon`/`PUBLIC` access.
- [x] Both Gherkin acceptance scenarios from Jira `SIAA-137` are mapped to concrete SQL controls and automated test assertions.

## 2. Security & Least-Privilege Invariants
- [x] `REVOKE USAGE ON SCHEMA public FROM anon` is enforced.
- [x] `REVOKE ALL ON ALL TABLES / SEQUENCES / FUNCTIONS IN SCHEMA public FROM PUBLIC, anon` is enforced.
- [x] Zero `FOR SELECT USING (true)` or `TO anon` or implicit `TO PUBLIC` policies remain on any `public` table.
- [x] `auth.jwt()->'user_metadata'` is NEVER used for authorization; all checks read `public.profiles` via `private` schema `SECURITY DEFINER` helpers.
- [x] `public.profiles` self-update vulnerability is closed (non-admins cannot `UPDATE` their own `role`, `status`, or `permissions`).
- [x] Admin-only audit tables (`security_audit_logs`, `pricing_rules_audit_logs`, `service_rate_audit_logs`) deny `cashier`, `mechanic`, and `inventory_clerk`.
- [x] Executive analytics RPCs (`get_executive_kpis`, `get_revenue_trend_7d`, `get_category_pnl`) enforce `admin` or `can_view_reports` permission inside the function body.
- [x] Mutating RPCs (`adjust_product_stock`, `process_pos_checkout`, `clock_in_shift`, `clock_out_shift`, `toggle_shift_break`, `log_security_event`) enforce `authenticated` + active role/ownership verification inside the function body.
- [x] `verify_profile_pin_hash` remains strictly restricted to `service_role`.

## 3. Performance & Compatibility
- [x] All `auth.uid()` and `private.*` calls inside RLS policies are wrapped in `(SELECT ...)` for PostgreSQL InitPlan caching.
- [x] All `SECURITY DEFINER` functions specify explicit `SET search_path`.
- [x] `service_role` server-side workflows (`createAdminClient()`) remain uninterrupted.
- [x] Existing append-only immutability revokes (`REVOKE UPDATE, DELETE, TRUNCATE`) on audit and transaction tables are preserved.

## 4. PostgREST Configuration
- [x] `supabase/config.toml` sets `[api].max_rows = 200` (within `100–500` requirement).
- [x] Anonymous OpenAPI schema introspection is disabled via schema privilege revocation and PostgREST role config.

## 5. Verification & CI Gates
- [x] Automated Node test suite (`lib/security/__tests__/rls-policy-hardening.test.ts`) verifies every security invariant.
- [x] `npx tsc --noEmit`, `npm run lint`, and `npm test` pass with zero regressions.
