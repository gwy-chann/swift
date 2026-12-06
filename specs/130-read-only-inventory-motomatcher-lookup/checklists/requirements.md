# Requirements Quality Checklist: SIAA-130

## Completeness & Traceability
- [x] User story aligns verbatim with Jira ticket `SIAA-130` (`[US-03] Read-Only Inventory, MotoMatcher Fitment & Bin Lookup Q&A`).
- [x] All 5 Gherkin acceptance criteria scenarios are captured with concrete inputs and expected outputs.
- [x] Dependencies `SIAA-128` and `SIAA-133` are verified present on `origin/main` and integrated via `lib/ai/tools.ts` and `lib/ai/gemini-client.ts`.

## Security & Read-Only Invariants
- [x] Zero Prisma write methods (`create`, `update`, `upsert`, `delete`, `$executeRaw`, `$transaction`) exist anywhere in `lib/ai/` or `app/api/ai/`.
- [x] Every registered tool declares `accessMode: "read-only"` and uses a non-mutating verb prefix (`search_*`, `lookup_*`).
- [x] Cashier Prisma `select` projections on `Product` strictly omit `cost` (both in direct product search and in MotoMatcher fitment product joins).
- [x] `lookup_stock_adjustment_logs` is restricted to `allowedRoles: ["admin"]`, excluded from Cashier Gemini declarations, and double-guarded inside `execute()` so `stockAdjustmentLog.findMany` is NEVER invoked for Cashier sessions.
- [x] Input guardrails in `lib/ai/guardrails.ts` intercept Cashier requests for supplier cost, profit margins, and stock adjustment history, politely directing to Admin while offering public retail/wholesale pricing.

## Grounding & Token Budget
- [x] Result capping enforces default `15` and hard max `20` rows per tool response, always returning `totalCount`, `returnedCount`, `truncated`, and `hasMatches`.
- [x] Empty-result responses include explicit anti-hallucination guidance (`hasMatches: false`) and system instruction forbids guessing SKUs, prices, or fitments.
- [x] Tool response payloads are bounded via `capToolPayload` (`MAX_TOOL_PAYLOAD_BYTES = 16,384`) in `lib/ai/gemini-client.ts`.

## UI & Design Tokens
- [x] No new UI components or CSS styles are introduced (uses existing SIAA-128 floating chat panel and markdown renderer). Zero hardcoded colors.

## Testability
- [x] Unit tests verify Cashier Prisma projections never select `Product.cost` and never invoke `stockAdjustmentLog.findMany`.
- [x] Integration tests verify SKU search, brand/category search, MotoMatcher fitment join, low-stock filter, out-of-stock filter, result capping, and empty-result anti-hallucination behavior.
