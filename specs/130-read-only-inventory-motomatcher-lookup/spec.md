# Feature Specification: Read-Only Inventory, MotoMatcher Fitment & Bin Lookup Q&A (SIAA-130)

**Feature Branch**: `feat/SIAA-130-ai-inventory-motomatcher-lookup`  
**Jira Ticket**: [SIAA-130](https://the-three-devsketeers.atlassian.net/browse/SIAA-130) (Epic: SIAA-127 — SWIFT Read-Only AI Assistant)  
**Dependencies**: SIAA-128 (Core AI Chat Shell & API Route), SIAA-133 (Read-Only Tool Registry & Action-Refusal Guardrails)  
**Status**: Ready for Implementation

---

## 1. User Story

**As a** Cashier or Admin assisting a customer or auditing stock,  
**I want to** ask natural-language questions about product stock, prices, rack/shelf/bin locations, and motorcycle compatibility (MotoMatcher),  
**so that** I can get accurate, real-time answers grounded strictly in SWIFT's inventory database without manually switching between Inventory and MotoMatcher screens.

---

## 2. Functional Requirements & Database Grounding

### FR-01: Read-Only Product Inventory & Bin Lookup Tool (`search_inventory_products`)
- Queries Prisma `Product` (`products`) strictly via the `ReadOnlyPrismaClient` Proxy (`findMany`, `count`).
- Supports natural-language search filters:
  - Free-text `query` matching across `sku`, `name`, `category`, `brand`, `model`, `description`, `location`, `rackId`, `shelfId`, and `binLocator` (case-insensitive substring).
  - Exact or partial `sku` lookup.
  - Optional facet filters: `category`, `brand`, `oem` (`boolean`), `location`/`rackId`/`shelfId`/`binLocator`.
  - Stock status filters:
    - `lowStockOnly`: products where `stock <= minThreshold`.
    - `outOfStockOnly`: products where `stock === 0`.
- Returns fields: `sku`, `name`, `category`, `brand`, `model`, `oem`, `stock`, `minThreshold`, `retail`, `wholesale`, `location`, `rackId`, `shelfId`, `binLocator`, `description`.
- **RBAC Field Projection**:
  - When `roleScope === "admin"`, `Product.cost` IS selected and returned.
  - When `roleScope === "cashier"`, `Product.cost` is **NEVER** included in the Prisma `select` clause and **NEVER** present in the returned DTO.
- **Result Capping**: Default `limit = 15`, hard ceiling `MAX_ROWS = 20`, returning `{ items, returnedCount, totalCount, truncated, hasMatches }`.

### FR-02: Read-Only MotoMatcher Fitment Lookup Tool (`lookup_motomatcher_fitments`)
- Queries Prisma `MotorcycleModel` (`motorcycle_models`) joined to `ProductFitment` (`product_fitments`) and `Product` (`products`) strictly via `ReadOnlyPrismaClient` (`findMany`).
- Supports filters: `query` (e.g., `"Honda Click 125i"`), `make`, `model`, `displacementCc`, `year` (matches `yearStart <= year && (yearEnd === null || yearEnd >= year)`), `category`, `fitmentType` (`OEM` / `Aftermarket`), and `inStockOnly`.
- Returns each matching motorcycle (`make`, `model`, `displacementCc`, `yearStart`, `yearEnd`, `category`) along with ONLY its linked `product_fitments` (`fitmentType`, `yearRange`, `notes`) and linked `Product` summary (`sku`, `name`, `brand`, `category`, `oem`, `stock`, `minThreshold`, `retail`, `wholesale`, `location`, `rackId`, `shelfId`, `binLocator`, plus `cost` ONLY for `admin`).
- Never invents unlinked compatibility; if no motorcycle or fitment matches, returns `totalModels: 0, totalFitments: 0, hasMatches: false` with an explicit anti-hallucination hint.
- **Result Capping**: Caps returned fitment rows to at most `20` (default `15`) with total count metadata.

### FR-03: Admin-Only Stock Adjustment Audit Log Tool (`lookup_stock_adjustment_logs`)
- Registered with `allowedRoles: ["admin"]` in the centralized read-only tool registry.
- **Defense-in-Depth**:
  1. Excluded from `getGeminiToolDeclarations("cashier")`.
  2. Rejected by `executeReadOnlyTool` with `ReadOnlyViolationError` if invoked with `roleScope !== "admin"`.
  3. Inside its own `execute` function, explicitly checks `context.roleScope !== "admin"` before touching `context.prisma`, guaranteeing `stockAdjustmentLog.findMany` is NEVER invoked for a Cashier.
  4. Input guardrail in `lib/ai/guardrails.ts` intercepts Cashier requests for internal cost, profit margins, and stock adjustment audit logs, politely stating they are Admin-only while offering public retail/wholesale pricing.
- Queries `StockAdjustmentLog` (`stock_adjustment_logs`) selecting `sku`, `adjustmentType`, `quantityDelta`, `previousStock`, `newStock`, `reason`, `userName`, `createdAt`, ordered by `createdAt` descending, capped at max `20` rows (default `15`) with `totalCount`.

### FR-04: Anti-Hallucination & Grounding Enforcement
- System instruction in `buildSwiftSystemInstruction` mandates calling the registered inventory / MotoMatcher / stock-adjustment tools before answering any catalog, stock, price, bin location, or compatibility question.
- When tools return zero matches (`hasMatches: false` / `totalCount: 0`), the assistant MUST explicitly state that no matching record exists in SWIFT's database and MUST NOT guess a price, SKU, stock level, or compatibility.
- Tool responses serialized to Gemini are bounded via `capToolPayload` (`MAX_TOOL_PAYLOAD_BYTES = 16,384`) to respect Gemini free-tier token budgets.

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1 — Product stock, price & bin location lookup
```gherkin
Given products contains SKU "BRK-HON-01" with stock 12, retail 350.00, rackId "R2", shelfId "S1", binLocator "B4"
When an Admin or Cashier asks "Do we have BRK-HON-01 in stock and where is it?"
Then the assistant queries Prisma (read-only) via search_inventory_products
And replies with the exact SKU, name, retail price (350.00), stock (12), and location (R2 / S1 / B4).
```

### Scenario 2 — MotoMatcher fitment lookup
```gherkin
Given motorcycle_models has "Honda Click 125i" linked via product_fitments to 3 products
When I ask "What parts fit a Honda Click 125i?"
Then the assistant queries lookup_motomatcher_fitments
And lists only those 3 linked products with their fitmentType, yearRange, retail price, and stock count
And never invents unlinked compatibility.
```

### Scenario 3 — Low-stock threshold query
```gherkin
Given 4 products have stock <= minThreshold
When I ask "Which products are low on stock?"
Then the assistant queries search_inventory_products with lowStockOnly=true
And returns the exact 4 products with their current stock and minThreshold values.
```

### Scenario 4 — Cashier cost & adjustment-log redaction
```gherkin
Given I am logged in as a cashier
When I ask "What is our supplier cost or profit margin on BRK-HON-01?" or "Who last adjusted stock on BRK-HON-01?"
Then the server strips Product.cost from all Prisma projections and blocks StockAdjustmentLog queries
And the assistant politely states that internal cost and stock audit logs are restricted to Admin users
While still offering public retail/wholesale pricing.
```

### Scenario 5 — Missing product / anti-hallucination
```gherkin
Given no matching product or motorcycle exists in SWIFT
When I ask "How much is a Ducati Panigale V4 titanium exhaust?"
Then the tools return 0 matches with hasMatches=false
And the assistant explicitly states no matching record exists in SWIFT's database and does not guess a price or SKU.
```

---

## 4. Non-Functional & Security Invariants

1. **Zero Write Surface**: All tools MUST declare `accessMode: "read-only"` and use ONLY `ctx.prisma` (`ReadOnlyPrismaClient` Proxy) read methods (`findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`). Zero Prisma writes, raw SQL, or mutating Server Action imports.
2. **Decimal Serialization**: Prisma `Decimal` fields (`retail`, `wholesale`, `cost`) must be safely normalized to plain numbers (`Number(...)` / `.toNumber()`) so JSON serialization and Gemini tool responses are clean and predictable.
3. **Token Budget Safety**: All list queries cap output at `<= 20` items (default `15`) and include `totalCount` + `truncated` metadata, and `gemini-client.ts` bounds serialized tool payloads with `capToolPayload`.
4. **Test Suite Compatibility**: Existing SIAA-128, SIAA-129, SIAA-133, SIAA-134, and SIAA-135 tests must continue passing without regression.
