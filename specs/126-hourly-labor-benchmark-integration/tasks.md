# Implementation Tasks: SIAA-126

## Phase 1: Domain Utilities & Unit Tests (TDD)
- [x] **T1.1**: Write failing unit tests in `lib/admin/__tests__/pricing-utils-duration.test.ts` covering `parseDurationToMinutes` and `computeBenchmarkSuggestion`.
- [x] **T1.2**: Implement `parseDurationToMinutes`, `formatMinutesLabel`, and `computeBenchmarkSuggestion` in `lib/admin/pricing-utils.ts`.
- [x] **T1.3**: Write failing unit tests in `lib/pos/__tests__/custom-labor.test.ts` covering `customLaborInputSchema` and `buildCustomLaborService`.
- [x] **T1.4**: Implement `lib/pos/custom-labor.ts` with Zod validation and `buildCustomLaborService`.

## Phase 2: POS Custom / Diagnostic Labor Billing UI & Realtime Sync
- [x] **T2.1**: Create `components/pos/custom-labor-modal.tsx` using SWIFT design tokens, clean modal header, presets + custom minutes, bay selector, live pro-rated quote, and equal-width action buttons.
- [x] **T2.2**: Update `components/pos/hybrid-catalog-pane.tsx` to accept `onOpenCustomLabor` & `hourlyLaborRate` and render the Custom / Diagnostic Labor trigger button.
- [x] **T2.3**: Wire `getPricingRulesAction`, `usePricingRulesRealtime`, and `<CustomLaborModal />` in `app/staff/pos/page.tsx`.

## Phase 3: Admin Flat-Rate Service Modal Benchmark Suggestions
- [x] **T3.1**: Update `components/admin/rates/new-service-modal.tsx` to accept `hourlyRate` and show the live benchmark suggestion with one-click **Apply**.
- [x] **T3.2**: Update `components/admin/rates/edit-service-modal.tsx` to accept `hourlyRate` and show the live benchmark suggestion with one-click **Apply**.
- [x] **T3.3**: Pass `hourlyRate` from `app/admin/rates/page.tsx` to `NewServiceModal` and `EditServiceModal`.

## Phase 4: Verification, Atomic Commits & PR
- [x] **T4.1**: Run unit tests, `npx tsc --noEmit`, and `npx eslint` in `.worktrees/SIAA-126`.
- [x] **T4.2**: Commit atomically per layer, run `graphify . --update` if available, push branch, and open PR via `gh pr create`.
