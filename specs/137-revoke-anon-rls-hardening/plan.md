# Technical Implementation Plan: SIAA-137 (`[SEC-01]`)

**Feature**: Revoke Anonymous Supabase Database Access & Enforce Strict Role-Scoped RLS Policies
**Branch**: `feat/SIAA-137-revoke-anon-rls-hardening`
**Date**: 2026-12-08

---

## 1. Architecture & File Change Map

| Layer | File Path | Action | Purpose |
|---|---|---|---|
| **Database Migration** | `supabase/migrations/20261208000000_revoke_anon_enforce_role_scoped_rls.sql` | Create | Revoke all `PUBLIC`/`anon` privileges & schema usage, create `private` RBAC helpers, replace all permissive RLS policies on 16 tables, harden all `SECURITY DEFINER` RPCs, drop legacy shift-punch overloads, disable PostgREST OpenAPI introspection |
| **PostgREST Config** | `supabase/config.toml` | Modify | Tighten `[api].max_rows` from `1000` to `200`; restrict `[api].schemas = ["public"]` |
| **Security Manifest** | `lib/security/rls-policy-manifest.ts` | Create | Typed canonical manifest of all 16 tables, dropped legacy policies, required role-scoped policies, 12 hardened RPCs, and PostgREST bounds |
| **Verification Tests** | `lib/security/__tests__/rls-policy-hardening.test.ts` | Create | Automated `node:test` suite verifying the SQL migration, `supabase/config.toml`, zero `anon`/permissive `USING (true)` regressions, and role-scoped authorization contracts |

---

## 2. Migration Execution Order (Single Atomic Transactional Migration)

1. **Section 1 — Revoke Schema, Table, Sequence, Function & Default Privileges from `PUBLIC` and `anon`**:
   - `REVOKE ALL ON ALL TABLES / SEQUENCES / FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;`
   - `REVOKE USAGE ON SCHEMA public FROM anon;`
   - `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ... FROM PUBLIC, anon;`
   - Re-assert `GRANT USAGE ON SCHEMA public TO authenticated, service_role;` and minimal table-level grants for `authenticated` and `service_role` (preserving append-only revokes).
2. **Section 2 — Private RBAC Helper Schema (`private`)**:
   - `CREATE SCHEMA IF NOT EXISTS private;`
   - `REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;`
   - `GRANT USAGE ON SCHEMA private TO authenticated, service_role;`
   - Create `private.is_service_role()`, `private.current_user_role()`, `private.has_any_role(public.user_role[])`, `private.has_permission(TEXT)`.
   - Harden `public.is_admin()` with `REVOKE ALL FROM PUBLIC, anon; GRANT EXECUTE TO authenticated, service_role;`.
3. **Section 3 — Role-Scoped RLS Policies Across All 16 `public` Tables**:
   - Ensure `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` on all 16 tables.
   - Drop every legacy permissive policy by exact name.
   - Create strict `TO authenticated` role-scoped policies using `(SELECT private.has_any_role(...))` / `(SELECT private.has_permission(...))` / `(SELECT auth.uid())`.
4. **Section 4 — Harden `SECURITY DEFINER` RPCs & Drop Obsolete Overloads**:
   - Drop obsolete 2-arg/1-arg shift punch overloads (`clock_in_shift(TEXT, TEXT)`, `clock_out_shift(UUID, TEXT)`, `toggle_shift_break(UUID)`).
   - Recreate with caller auth + active role/permission checks:
     - `public.adjust_product_stock(TEXT, TEXT, INTEGER, TEXT, TEXT)`
     - `public.process_pos_checkout(JSONB, JSONB)`
     - `public.get_moto_matcher_matrix(UUID, TEXT, TEXT)`
     - `public.get_executive_kpis(DATE)`
     - `public.get_revenue_trend_7d(DATE)`
     - `public.get_category_pnl(TIMESTAMPTZ, TIMESTAMPTZ)`
     - `public.log_security_event(TEXT, TEXT, TEXT, JSONB)`
     - `public.clock_in_shift(TEXT, TEXT, UUID)`
     - `public.clock_out_shift(UUID, TEXT, UUID)`
     - `public.toggle_shift_break(UUID, UUID)`
   - Explicitly `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon;` and `GRANT EXECUTE ... TO authenticated, service_role;` (keeping `verify_profile_pin_hash` restricted to `service_role` only).
5. **Section 5 — PostgREST OpenAPI Introspection Lock**:
   - Guarded `DO $$ BEGIN ALTER ROLE authenticator SET pgrst.openapi_mode = 'disabled'; EXCEPTION WHEN undefined_object OR insufficient_privilege THEN NULL; END $$;` paired with `REVOKE USAGE ON SCHEMA public FROM anon`.

---

## 3. Test & Verification Plan

1. **Automated Unit/Contract Tests (`npm test`)**:
   - Run `lib/security/__tests__/rls-policy-hardening.test.ts` + entire existing 133-file test suite to verify zero regressions.
2. **Type Safety & Lint**:
   - Run `npx tsc --noEmit` and `npm run lint` inside `.worktrees/SIAA-137`.
3. **Manual PostgREST Verification (documented in `quickstart.md`)**:
   - Confirm `curl` with `NEXT_PUBLIC_SUPABASE_ANON_KEY` against `/rest/v1/transactions?select=*`, `/rest/v1/profiles?select=*`, `/rest/v1/rpc/get_executive_kpis`, and `/rest/v1/` (OpenAPI) returns `401`/`403` (`42501` permission denied) or empty OpenAPI schema.
