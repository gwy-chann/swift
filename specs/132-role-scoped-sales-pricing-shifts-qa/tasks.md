# Implementation Tasks: SIAA-132

## Phase 1: Timezone Utility (Asia/Manila UTC+8)
- [x] **T001** Create `lib/ai/manila-time.ts` with `MANILA_TIMEZONE`, `resolveManilaDateRange`, and `formatManilaTimestamp` handling UTC+8 midnight boundaries without DST or host-TZ dependence.

## Phase 2: Role-Scoped Read-Only Tools
- [x] **T002** Create `lib/ai/tools/sales-pricing-shifts.ts` implementing Admin-only tools (`get_sales_summary`, `get_pricing_rules`, `get_pricing_and_rate_audit_logs`, `get_staff_shifts`, `get_staff_directory`) with explicit `Profile` PII exclusion and Decimal normalization.
- [x] **T003** Implement Cashier/Admin self-scoped tools (`get_receipt_details`, `get_my_shifts`) in `lib/ai/tools/sales-pricing-shifts.ts` with mandatory server-side `context.userId` filtering and fail-closed `ReadOnlyViolationError`.
- [x] **T004** Export idempotent `registerSalesPricingShiftTools()` registering all 7 read-only tools in `lib/ai/tools.ts`.

## Phase 3: Gemini Client & Guardrails Integration
- [x] **T005** Update `lib/ai/gemini-client.ts` to call `registerSalesPricingShiftTools()` before `getGeminiToolDeclarations(params.roleScope)` and clarify Cashier vs Admin data boundaries in `buildSwiftSystemInstruction`.
- [x] **T006** Update `lib/ai/guardrails.ts` to block Cashier requests for wholesale/retail/aftermarket markups, pricing rules, store revenue, service rate changes, and other staff shifts while preserving Cashier self-shift and own-receipt queries.

## Phase 4: Test-Driven Verification & Convergence
- [x] **T007** Create `lib/ai/__tests__/sales-pricing-shifts-tools.test.ts` covering Manila UTC+8 edge cases, all 5 Gherkin scenarios, Admin-only tool exclusion from `getGeminiToolDeclarations("cashier")`, fail-closed RBAC, and `Profile` PII exclusion.
- [x] **T008** Run `npx tsc --noEmit`, `npm run lint`, full `lib/ai/__tests__/*.test.ts` suite, and `graphify . --update`.
- [x] **T009** Mark all tasks complete, create atomic commits with `[SIAA-132]`, push branch, and open Pull Request.
