# Tasks: SIAA-120 Pricing Markup Rules & Labor Benchmark Sync & Audit Visibility

## Phase 1: Server Action & Business Logic Fixes (Red-Green-Refactor)
- [x] **T-1.1**: Write unit tests in `lib/admin/__tests__/pricing-audit-actions.test.ts` verifying that partial updates to `hourlyLaborRate` preserve existing markup values and produce audit logs.
- [x] **T-1.2**: Update `updatePricingRulesAction` in `lib/admin/pricing-actions.ts` to fetch active pricing rules from Supabase before computing delta and writing updates.
- [x] **T-1.3**: Implement `getPricingAuditLogsAction` in `lib/admin/pricing-actions.ts` to query `public.pricing_rules_audit_logs` and `public.service_rate_audit_logs`.

## Phase 2: Client Component Synchronization
- [x] **T-2.1**: Update `components/admin/rates/hourly-benchmark-card.tsx` to reactively sync `baseRate` and `inputRate` when the `initialHourlyRate` prop changes.
- [x] **T-2.2**: Review and refine `components/admin/rates/global-markup-card.tsx` hydration to prevent unwanted overrides of user input during background revalidation.

## Phase 3: Admin Logs UI Extension
- [x] **T-3.1**: Create `components/admin/logs/pricing-audit-panel.tsx` with filter by audit category and formatted old vs new comparisons.
- [x] **T-3.2**: Update `app/admin/logs/page.tsx` with a dual-tab navigation header (Stock Adjustments vs Pricing & Labor Rates Audit).

## Phase 4: Verification, Lint & Atomic Commits
- [x] **T-4.1**: Execute `npm test`, `npm run typecheck`, and `npm run lint` inside the worktree.
- [x] **T-4.2**: Verify interactive reproduction flow (persistence across F5, input sync, audit display).
- [x] **T-4.3**: Create atomic commits following Conventional Commits with `[SIAA-120]`.
