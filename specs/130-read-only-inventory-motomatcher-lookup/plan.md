# Technical Implementation Plan: SIAA-130

## 1. Architecture Overview

SIAA-130 plugs three read-only domain tools into the SIAA-133 centralized tool registry (`lib/ai/tools.ts`) and wires them into the SIAA-128/135 Gemini tool-calling loop (`lib/ai/gemini-client.ts`):

```
User Chat (Admin/Cashier)
  └─ POST /api/ai/chat (app/api/ai/chat/route.ts)
       └─ handleAiChatPost (lib/ai/chat-service.ts)
            ├─ 1. Auth & Role Scope (resolveAiChatAuth -> "admin" | "cashier")
            ├─ 2. Input Guardrails (lib/ai/guardrails.ts — blocks Cashier cost/audit log requests)
            ├─ 3. Action Refusal (lib/ai/action-refusal.ts — blocks write/mutation commands)
            ├─ 4. Rate Limiter & Context Bounds
            └─ 5. generateGeminiReply (lib/ai/gemini-client.ts)
                   ├─ registerInventoryReadOnlyTools() (idempotent)
                   ├─ getGeminiToolDeclarations(roleScope)
                   │    ├─ Admin:   search_inventory_products, lookup_motomatcher_fitments, lookup_stock_adjustment_logs
                   │    └─ Cashier: search_inventory_products, lookup_motomatcher_fitments
                   └─ Tool Loop (<= 4 rounds) -> executeReadOnlyTool -> ReadOnlyPrismaClient Proxy
                        └─ capToolPayload(result, MAX_TOOL_PAYLOAD_BYTES) -> Gemini functionResponse
```

## 2. File-Level Boundary Mapping

| File | Responsibility |
|---|---|
| `lib/ai/inventory-tools.ts` (NEW) | Defines & exports `searchInventoryProductsTool`, `lookupMotomatcherFitmentsTool`, `lookupStockAdjustmentLogsTool`, projection builders (`buildProductSelectForRole`), normalization helpers, and `registerInventoryReadOnlyTools()`. |
| `lib/ai/gemini-client.ts` (MODIFY) | Calls `registerInventoryReadOnlyTools()` before resolving declarations; strengthens `buildSwiftSystemInstruction` with mandatory tool-grounding and anti-hallucination rules; applies `capToolPayload` to tool results before returning `functionResponse`. |
| `lib/ai/guardrails.ts` (MODIFY) | Adds stock-adjustment audit query phrases (`who last adjusted`, `last adjusted stock`, `stock adjustment log`, `stock adjustment history`) to `ADMIN_ONLY_DATA_PHRASES`; refines `ADMIN_ONLY_FORBIDDEN` refusal to explicitly offer public retail/wholesale pricing. |
| `lib/ai/__tests__/inventory-tools.test.ts` (NEW) | Comprehensive unit + integration tests covering all 5 Gherkin scenarios, Cashier Prisma projection redaction (`cost` omitted, `stockAdjustmentLog.findMany` never called), SKU/brand/category search, low-stock/out-of-stock filters, MotoMatcher fitment join, result capping, and empty-result anti-hallucination behavior. |

## 3. Security & Correctness Verification Strategy

1. **Projection Audit (Unit)**: Mock `ReadOnlyPrismaClient` captures exact `select` arguments passed to `product.findMany` and `motorcycleModel.findMany`. Assert `"cost" in select === false` for `roleScope: "cashier"` and `select.cost === true` for `roleScope: "admin"`.
2. **Audit Log Isolation (Unit)**: Mock `stockAdjustmentLog.findMany` with a spy counter. Assert `executeReadOnlyTool` throws `ReadOnlyViolationError` for `roleScope: "cashier"`, `getGeminiToolDeclarations("cashier")` omits `lookup_stock_adjustment_logs`, and spy call count remains `0`.
3. **Zero Write Surface**: Existing `lib/ai/__tests__/read-only-guardrails.test.ts` statically scans every `.ts` file under `lib/ai/` and `app/api/ai/` to guarantee zero Prisma write calls or Server Action imports.
4. **End-to-End Guardrail + Chat Service Integration**: Test `handleAiChatPost` with Cashier asking `"What is our supplier cost or profit margin on BRK-HON-01?"` and `"Who last adjusted stock on BRK-HON-01?"` to verify polite Admin-only refusal that still offers retail/wholesale pricing.
