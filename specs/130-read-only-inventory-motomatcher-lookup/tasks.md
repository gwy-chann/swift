# Implementation Tasks: SIAA-130

## Phase A — Specification & Design Artifacts (Unit 1)
- [x] **T01**: Create `spec.md`, `research.md`, `checklists/requirements.md`, `data-model.md`, `contracts/inventory-tools.contract.ts`, `plan.md`, `quickstart.md`, and `tasks.md` under `specs/130-read-only-inventory-motomatcher-lookup/`.

## Phase B — Read-Only Inventory, MotoMatcher & Stock Audit Tools (Unit 2 — TDD)
- [x] **T02**: Write failing unit & integration tests in `lib/ai/__tests__/inventory-tools.test.ts` covering:
  - Cashier `Product` projection omits `cost` (both product search and MotoMatcher fitment join).
  - Admin `Product` projection includes `cost`.
  - Cashier cannot see or execute `lookup_stock_adjustment_logs` and `stockAdjustmentLog.findMany` is never invoked.
  - Admin can query `lookup_stock_adjustment_logs` with SKU filter and result capping.
  - SKU search, brand/category/location search, `lowStockOnly` (`stock <= minThreshold`), and `outOfStockOnly` (`stock === 0`).
  - MotoMatcher fitment join (`make`, `model`, `displacementCc`, `year`, `fitmentType`, `inStockOnly`) returning only linked products.
  - Result capping (`<= 20` rows, default `15`) with `totalCount`, `returnedCount`, and `truncated`.
  - Empty-result anti-hallucination metadata (`hasMatches: false`, `totalCount: 0`, explicit guidance message).
  - Guardrail + `handleAiChatPost` Cashier refusal for `"What is our supplier cost or profit margin on BRK-HON-01?"` and `"Who last adjusted stock on BRK-HON-01?"`.
- [x] **T03**: Implement `lib/ai/inventory-tools.ts` with `searchInventoryProductsTool`, `lookupMotomatcherFitmentsTool`, `lookupStockAdjustmentLogsTool`, and `registerInventoryReadOnlyTools()`.

## Phase C — Gemini Tool Wiring, Payload Capping & Guardrail Refinement (Unit 3)
- [x] **T04**: Update `lib/ai/gemini-client.ts` to register inventory read-only tools idempotently, enforce anti-hallucination grounding instructions in `buildSwiftSystemInstruction`, and bound tool results with `capToolPayload`.
- [x] **T05**: Update `lib/ai/guardrails.ts` to include stock adjustment history phrases in `ADMIN_ONLY_DATA_PHRASES` and ensure `ADMIN_ONLY_FORBIDDEN` refusal offers public retail/wholesale pricing.

## Phase D — Verification, Convergence & Atomic Commits (Unit 4)
- [x] **T06**: Run full AI test suite (`lib/ai/__tests__/*.test.ts`), `npx tsc --noEmit`, and `npm run lint` inside `.worktrees/SIAA-130`.
- [x] **T07**: Mark all tasks complete, commit atomically by architectural layer, push branch, open PR via `gh pr create`, and clean up worktree.
