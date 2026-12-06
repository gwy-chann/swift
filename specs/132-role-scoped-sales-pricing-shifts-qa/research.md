# Technical Research: SIAA-132 Role-Scoped Sales, Pricing & Shifts Q&A

## 1. Existing AI Architecture Audit
- **Tool Registry (`lib/ai/tools.ts`)**: Provides `registerReadOnlyTool`, `getRegisteredReadOnlyTools(roleScope)`, `getGeminiToolDeclarations(roleScope)`, `executeReadOnlyTool`, and `createReadOnlyPrismaClient` (ES Proxy whitelisting `findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`).
- **Gemini Client (`lib/ai/gemini-client.ts`)**: Runs a bounded tool-calling loop (`MAX_TOOL_CALL_ROUNDS = 4`) calling `getGeminiToolDeclarations(params.roleScope)` and `executeReadOnlyTool(...)`.
- **Input Guardrails (`lib/ai/guardrails.ts`)**: Evaluates `ADMIN_ONLY_DATA_PHRASES` for `roleScope === "cashier"` before consuming Gemini quota. Currently covers `monthly revenue`, `total revenue`, `global markup rule`, `markup percentage`, `audit log`; needs expansion for `wholesale markup(s)`, `retail markup`, `aftermarket markup`, `markup rules`, `pricing rules`, `store revenue`, `service rate changes`, and `who else is clocked in` / `other staff shift`.
- **Static Read-Only Enforcement**:
  - `eslint.config.mjs` enforces `no-restricted-syntax` (forbidding Prisma write methods and raw/transaction calls) and `no-restricted-imports` (forbidding `*/actions*`) across `lib/ai/**/*.ts` and `app/api/ai/**/*.ts`.
  - `lib/ai/__tests__/read-only-guardrails.test.ts` runs a static regex audit across `lib/ai/**` and tests `tools.ts` with `resetReadOnlyToolRegistryForTests()`.

## 2. Registry Isolation Design Decision
- `read-only-guardrails.test.ts` asserts `getGeminiToolDeclarations("admin").length === 1` after registering 1 synthetic tool on a clean registry.
- **Decision**: Export an idempotent `registerSalesPricingShiftTools()` from `lib/ai/tools/sales-pricing-shifts.ts` and invoke it inside `generateGeminiReply()` in `lib/ai/gemini-client.ts` (before `getGeminiToolDeclarations(params.roleScope)`).
- **Benefit**: Zero side-effect pollution when `lib/ai/tools.ts` is imported in isolation; guaranteed registration in production; clean test isolation via `beforeEach(registerSalesPricingShiftTools)` and `afterEach(resetReadOnlyToolRegistryForTests)`.

## 3. Timezone Boundary Strategy (`Asia/Manila` / UTC+8)
- The Philippines observes Philippine Standard Time (`UTC+8`) year-round with **no Daylight Saving Time (DST)**.
- Computing Manila day boundaries using fixed `+08:00` offset arithmetic (`MANILA_OFFSET_MS = 8 * 60 * 60 * 1000`) is 100% deterministic across all server locales (UTC containers on Vercel/Render, Windows dev machines, Linux CI) without relying on host OS `TZ` settings.
- Edge case verified: At `2026-12-07T01:30:00+08:00` (`2026-12-06T17:30:00.000Z`), Manila `"today"` starts at `2026-12-06T16:00:00.000Z` and ends at `2026-12-07T15:59:59.999Z`.

## 4. Prisma Decimal Normalization
- Prisma `Decimal` fields (`subtotal`, `discountAmount`, `totalDue`, `vatableSales`, `vatAmount`, `taxExemptSales`, `retailMarkup`, `wholesaleMarkup`, `aftermarketMarkup`, `hourlyLaborRate`, `oldRate`, `newRate`) may arrive as `Decimal` objects, strings, or numbers in runtime/mocked environments.
- A pure `toMoneyNumber(val: unknown): number` helper safely converts `Decimal`/string/number to a finite 2-decimal number (`Math.round(n * 100) / 100`) for JSON serialization to Gemini.
