# Technical Implementation Plan: SIAA-126

## 1. Architecture & Boundary Map

1. **Pure Domain Utilities (`lib/admin/pricing-utils.ts` & `lib/pos/custom-labor.ts`)**
   - `parseDurationToMinutes(duration: string): number | null` — parses human duration strings (`"45m"`, `"45 mins"`, `"1.5h"`, `"1h 30m"`, `"90"`) into integer minutes.
   - `formatMinutesLabel(minutes: number): string` — formats minutes compactly (`45` -> `"45m"`, `90` -> `"90m"`).
   - `computeBenchmarkSuggestion(duration: string, hourlyRate: number): BenchmarkSuggestion | null` — combines duration parsing + `calculateProRatedLaborCharge`.
   - `buildCustomLaborService(input: CustomLaborInput, hourlyRate: number)` — validates with Zod (`customLaborInputSchema`), computes fee via `calculateProRatedLaborCharge`, and returns a `LaborService` with unique `CUST-LAB-*` code and descriptive name.

2. **POS Integration (`components/pos/custom-labor-modal.tsx`, `components/pos/hybrid-catalog-pane.tsx`, `app/staff/pos/page.tsx`)**
   - `app/staff/pos/page.tsx`:
     - Hydrate `hourlyLaborRate` on mount using `getPricingRulesAction()` (default `450`).
     - Subscribe to `usePricingRulesRealtime({ onUpdate: (rules) => setHourlyLaborRate(rules.hourlyLaborRate) })`.
     - Manage `isCustomLaborModalOpen` state and render `<CustomLaborModal />`.
     - On confirm, pass the built `LaborService` into existing `handleSelectService` so cart, toast, checkout, receipt, and work order auto-provisioning work seamlessly.
   - `components/pos/hybrid-catalog-pane.tsx`:
     - Add optional `onOpenCustomLabor?: () => void` and `hourlyLaborRate?: number` props.
     - Render a prominent **"+ Custom / Diagnostic Labor"** button in the category/action bar (and an inline quick-action card when viewing the `SERVICES` tab) showing the active hourly rate.
   - `components/pos/custom-labor-modal.tsx`:
     - Clean modal header (no decorative icons per `SIAA-119`), job description input, bay selector, quick duration presets (`15m`, `30m`, `45m`, `60m`, `90m`, `120m`) + custom minute input, live pro-rated quote preview, and equal-width `Cancel` / `Add to Cart` buttons.

3. **Admin Rates Modal Integration (`components/admin/rates/new-service-modal.tsx`, `components/admin/rates/edit-service-modal.tsx`, `app/admin/rates/page.tsx`)**
   - Pass `hourlyRate={hourlyRate}` from `app/admin/rates/page.tsx` to both `NewServiceModal` and `EditServiceModal`.
   - Inside both modals, compute `computeBenchmarkSuggestion(duration, hourlyRate)` via `useMemo`.
   - When non-null, render a compact token-styled suggestion row below the rate/duration fields with a one-click **Apply** button that sets `rate` to `suggestion.suggestedFee.toFixed(2)`.

## 2. Test Plan (TDD)

- `lib/admin/__tests__/pricing-utils-duration.test.ts` — unit tests for `parseDurationToMinutes` and `computeBenchmarkSuggestion` (presets, decimals, compound `1h 30m`, invalid/zero strings).
- `lib/pos/__tests__/custom-labor.test.ts` — unit tests for `buildCustomLaborService` (valid calculation, unique codes, validation errors for empty title / invalid duration / non-positive hourly rate, cart integration).
