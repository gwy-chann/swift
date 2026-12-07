# Implementation Tasks: SIAA-137 (`[SEC-01]`)

**Feature**: Revoke Anonymous Supabase Database Access & Enforce Strict Role-Scoped RLS Policies
**Branch**: `feat/SIAA-137-revoke-anon-rls-hardening`
**Date**: 2026-12-08

---

## Phase 1: Specification & Contracts
- [x] **T001** Create `specs/137-revoke-anon-rls-hardening/spec.md` with Mike Cohn user story, audit findings, Gherkin acceptance criteria, and functional/non-functional requirements.
- [x] **T002** Create `specs/137-revoke-anon-rls-hardening/research.md` documenting all 16 public tables, 27 functions, client/server usage audit, and PostgREST OpenAPI/row-limit decisions.
- [x] **T003** Create `specs/137-revoke-anon-rls-hardening/checklists/requirements.md` validating security, RLS performance, and completeness gates.
- [x] **T004** Create `specs/137-revoke-anon-rls-hardening/data-model.md`, `contracts/rls-security-contracts.ts`, `plan.md`, `quickstart.md`, and `tasks.md`.

## Phase 2: Database Security Migration & PostgREST Hardening
- [x] **T005** Author `supabase/migrations/20261208000000_revoke_anon_enforce_role_scoped_rls.sql`:
  - Revoke all `PUBLIC` and `anon` table, sequence, function, schema, and default privileges in `public`.
  - Create non-exposed `private` schema with `SECURITY DEFINER` RBAC helpers (`is_service_role`, `current_user_role`, `has_any_role`, `has_permission`).
  - Drop all legacy `USING (true)` / `TO anon` / `TO PUBLIC` policies and enforce strict role-scoped `TO authenticated` RLS policies across all 16 `public` tables.
  - Drop obsolete shift-punch overloads and harden all 12 `SECURITY DEFINER` RPCs with explicit `authenticated` + active role/permission verification and `REVOKE EXECUTE FROM PUBLIC, anon`.
  - Disable anonymous PostgREST OpenAPI introspection via guarded `ALTER ROLE authenticator SET pgrst.openapi_mode = 'disabled'`.
- [x] **T006** Harden `supabase/config.toml`: cap `[api].max_rows = 200` and restrict `[api].schemas = ["public"]`.

## Phase 3: Security Policy Manifest & Automated Verification Tests
- [x] **T007** Create `lib/security/rls-policy-manifest.ts` exporting the canonical table RLS matrix, hardened RPC authorization matrix, and PostgREST config bounds.
- [x] **T008** Create `lib/security/__tests__/rls-policy-hardening.test.ts` validating migration SQL invariants, zero `anon`/permissive regressions, RPC guards, and `supabase/config.toml` bounds.

## Phase 4: Verification, Graphify Sync & Pull Request
- [x] **T009** Run `npx tsc --noEmit`, `npm run lint`, and `npm test` inside `.worktrees/SIAA-137`.
- [x] **T010** Update `tasks.md` completion states, commit atomically per `.agents/rules/atomic-commit.md`, push branch, and open Pull Request via `gh pr create`.
