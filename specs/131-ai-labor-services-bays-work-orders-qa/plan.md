# Implementation Plan — SIAA-131

## 1. Architecture Overview

SIAA-131 adds three read-only domain grounding tools to the centralized AI tool registry (`lib/ai/tools.ts`) established by SIAA-133, wiring them cleanly into the Gemini function-calling loop (`lib/ai/gemini-client.ts`):

```
User (Admin / Cashier)
  └─> POST /api/ai/chat (handleAiChatPost)
        ├─> Auth + RBAC + Input Guardrails + Action Refusal + Rate Limiter
        └─> generateGeminiReply (lib/ai/gemini-client.ts)
              ├─> ensureWorkshopReadOnlyToolsRegistered()
              ├─> getGeminiToolDeclarations(roleScope)
              │     ├─> lookup_labor_services
              │     ├─> get_service_bay_availability
              │     └─> lookup_work_orders
              └─> executeReadOnlyTool -> ReadOnlyPrismaClient Proxy
                    ├─> prisma.laborService.findMany
                    ├─> prisma.serviceBay.findMany
                    └─> prisma.workOrder.findMany
```

## 2. File & Boundary Map

| File | Responsibility | Change Type |
| --- | --- | --- |
| `lib/ai/workshop-tools.ts` | Implements and registers `lookup_labor_services`, `get_service_bay_availability`, and `lookup_work_orders`, DTO mappers, status normalizer, and safe mechanic projection. | **New** |
| `lib/ai/gemini-client.ts` | Imports `ensureWorkshopReadOnlyToolsRegistered`, ensures workshop tools are active before calling Gemini, bounds tool response payloads via `capToolPayload` when oversized, and reinforces tool-grounding / not-found rules in `buildSwiftSystemInstruction`. | **Modified** |
| `lib/ai/__tests__/workshop-tools.test.ts` | Comprehensive unit & integration tests covering all 4 Gherkin scenarios, Prisma query filter assertions (`active: true`, `mechanic: { select: { fullName: true } }`), Cashier vs Admin `includeInactive` enforcement, bay status counts against seeded data shape, and end-to-end `handleAiChatPost` pass-through. | **New** |

## 3. Verification Strategy

1. **Unit & Integration Tests (`node --test`)**:
   - Verify `lookup_labor_services` passes `where: { active: true }` by default, filters out inactive rows, and ignores `includeInactive: true` for `cashier` while honoring it for `admin`.
   - Verify `get_service_bay_availability` computes accurate `availableCount`, `occupiedCount`, `queuedCount`, `totalBays`, returns ordered bays, and attaches only active linked work orders with `mechanicName` only.
   - Verify `lookup_work_orders` queries by `orderNumber`, `plateNumber`, `customerName`, `status` (`IN_PROGRESS` / `IN PROGRESS`), and asserts `select.mechanic` ONLY contains `{ fullName: true }` with zero email/PIN/auth fields in returned DTOs.
   - Verify Scenario 4 (`WO-9999` not found) returns `found: false` with a clear `"not found in SWIFT"` message.
   - Verify live seeded data fixture (`supabase/seed.sql` records: 6 labor services, 4 bays, 3 work orders) produces exact counts and field values.
   - Verify all existing AI test suites (`read-only-guardrails.test.ts`, `ai-chat-api.test.ts`, `ai-guardrails.test.ts`, `ai-resilience.test.ts`, `suggested-prompts.test.ts`) continue to pass with zero regressions.
2. **Static Verification**:
   - `npx tsc --noEmit`
   - `npm run lint`
   - `graphify . --update`
