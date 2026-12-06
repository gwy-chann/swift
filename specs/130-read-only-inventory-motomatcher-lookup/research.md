# Research & Architecture Notes: SIAA-130

## 1. Existing AI Architecture Audit

Inspected the existing SWIFT AI Assistant stack on `origin/main` (`f76a37a`):
- **`lib/ai/tools.ts` (SIAA-133)**: Provides `registerReadOnlyTool`, `getRegisteredReadOnlyTools`, `getGeminiToolDeclarations`, `executeReadOnlyTool`, `createReadOnlyPrismaClient`, and `ReadOnlyViolationError`.
  - **Key Constraint**: `createReadOnlyPrismaClient` wraps each Prisma model delegate in an ES `Proxy` that ONLY permits `findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, and `groupBy`. Accessing any other property on a model delegate (including Prisma's `prisma.product.fields`) throws `ReadOnlyViolationError`.
  - **Implication for Low-Stock Filter (`stock <= minThreshold`)**: Because `prisma.product.fields.minThreshold` cannot be accessed through the Proxy, and `$queryRaw` is forbidden, `search_inventory_products` with `lowStockOnly: true` fetches candidate rows using the role-safe `select` projection ordered by `[{ stock: "asc" }, { sku: "asc" }]`, filters `row.stock <= row.minThreshold` in TypeScript, computes exact `totalCount`, and slices to `limit` (`<= 20`). For `outOfStockOnly: true`, Prisma `where: { stock: { lte: 0 } }` is applied directly at the DB layer.
- **`lib/ai/gemini-client.ts` (SIAA-128/133/134/135)**:
  - Runs a bounded tool-calling loop (`MAX_TOOL_CALL_ROUNDS = 4`) using `getGeminiToolDeclarations(roleScope)` and `executeReadOnlyTool(...)`.
  - Currently does not call `registerInventoryReadOnlyTools()` yet (no domain tools were registered prior to SIAA-130).
  - Should also bound tool response payloads with `capToolPayload` from `lib/ai/context-bounds.ts` before sending `functionResponse` back to Gemini so large query results never exceed `AI_CHAT_LIMITS.MAX_TOOL_PAYLOAD_BYTES` (16 KB).
- **`lib/ai/guardrails.ts` (SIAA-134)**:
  - Deterministic pre-filter intercepts Cashier requests for `ADMIN_ONLY_DATA_PHRASES` (`supplier cost`, `profit margin`, `audit log`, `stock adjustment audit`, etc.).
  - Gap identified for SIAA-130 Scenario 4: `"Who last adjusted stock on BRK-HON-01?"` is not yet matched by `ADMIN_ONLY_DATA_PHRASES`, and the `ADMIN_ONLY_FORBIDDEN` refusal text should explicitly mention that public retail and wholesale pricing remain available for Cashier queries.
- **`lib/ai/__tests__/read-only-guardrails.test.ts` (SIAA-133)**:
  - Audits all production files in `lib/ai` and `app/api/ai` for zero Prisma writes, zero raw SQL, and zero mutating Server Action imports.
  - Tests `registerReadOnlyTool` / `getGeminiToolDeclarations` in isolation using `resetReadOnlyToolRegistryForTests()` in `afterEach`.
  - **Important Design Decision**: Do NOT auto-register tools as a top-level side effect of importing `lib/ai/tools.ts`, so `read-only-guardrails.test.ts` continues to observe an empty registry until `registerInventoryReadOnlyTools()` is explicitly invoked (in `generateGeminiReply` and in SIAA-130 tests).

## 2. Prisma Schema Alignment (`prisma/schema.prisma`)

Verified exact Prisma model and field names:
- **`Product`** (`@@map("products")`):
  - `id`, `sku`, `name`, `category`, `brand`, `model`, `cost` (Decimal — Admin only), `wholesale` (Decimal), `retail` (Decimal), `stock` (Int), `minThreshold` (Int), `location` (String?), `rackId` (String?), `shelfId` (String?), `binLocator` (String?), `oem` (Boolean), `description` (String?).
- **`MotorcycleModel`** (`@@map("motorcycle_models")`):
  - `id`, `make`, `model`, `displacementCc` (Int), `yearStart` (Int), `yearEnd` (Int?), `category` (String), relation `fitments: ProductFitment[]`.
- **`ProductFitment`** (`@@map("product_fitments")`):
  - `id`, `productId`, `modelId`, `fitmentType` (String), `yearRange` (String?), `notes` (String?), relations `product: Product`, `model: MotorcycleModel`.
- **`StockAdjustmentLog`** (`@@map("stock_adjustment_logs")`):
  - `id`, `sku`, `adjustmentType`, `quantityDelta`, `previousStock`, `newStock`, `reason`, `userName`, `createdAt`.

## 3. Multi-Token Search Normalization

Natural-language queries like `"Honda Click 125i"` or `"BRK-HON-01"` may span `make`, `model`, and `displacementCc` (e.g., `make = "Honda"`, `model = "Click 125i"` or `model = "Click"` + `displacementCc = 125`).
- For `lookup_motomatcher_fitments`, splitting `query` into alphanumeric tokens and matching each token across `make`, `model`, `category`, or numeric `displacementCc` (with `AND` across tokens) ensures `"Honda Click 125i"` accurately finds `make: "Honda", model: "Click 125i"` as well as `make: "Honda", model: "Click", displacementCc: 125`.
- For `search_inventory_products`, exact SKU match or tokenized multi-field `contains` (case-insensitive) across `sku`, `name`, `brand`, `category`, `model`, `location`, `rackId`, `shelfId`, `binLocator`, `description` provides high recall without false matches.
