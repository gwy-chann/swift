# Technical Implementation Plan: SIAA-133

## 1. Architecture Overview

```mermaid
flowchart LR
    U[POST /api/ai/chat] --> A[Auth & RBAC Guard\nauth-guard.ts]
    A --> V[Payload Validator\nvalidation.ts]
    V --> R[Action-Refusal Guardrail\naction-refusal.ts]
    R -- Mutation Intent --> REF[Polite Read-Only Refusal\n+ SWIFT Route Pointer\n0 DB writes, 0 LLM calls]
    R -- Read-Only Query --> G[Gemini Client\ngemini-client.ts]
    G <--> T[Read-Only Tool Registry\ntools.ts]
    T --> P[ReadOnlyPrismaClient Proxy\nfindMany/findFirst/findUnique/count/aggregate/groupBy]
```

## 2. File-by-File Plan

| File | Action | Purpose |
| --- | --- | --- |
| `lib/ai/tools.ts` | **Create** | Centralized read-only Gemini tool registry, `ReadOnlyViolationError`, `createReadOnlyPrismaClient` ES Proxy, `registerReadOnlyTool`, `getRegisteredReadOnlyTools`, `getGeminiToolDeclarations`, `executeReadOnlyTool`. |
| `lib/ai/action-refusal.ts` | **Create** | Deterministic pre-flight mutation-intent detector, role-aware SWIFT route map, and polite refusal message builder (`evaluateActionRefusal`, `SWIFT_ROUTE_GUIDANCE`). |
| `lib/ai/gemini-client.ts` | **Update** | Upgrade `buildSwiftSystemInstruction` with full read-only refusal policy & route pointers; integrate bounded read-only tool-calling loop with `getGeminiToolDeclarations` and `executeReadOnlyTool`. |
| `lib/ai/chat-service.ts` | **Update** | Run `evaluateActionRefusal` on the latest user message before invoking `generateReply`; pass `userId` into `generateReply` for tool context. |
| `eslint.config.mjs` | **Update** | Add scoped read-only static guard over `lib/ai/**/*.ts` and `app/api/ai/**/*.ts` (excluding `lib/ai/__tests__/**`) forbidding Prisma write methods and mutating Server Action imports. |
| `lib/ai/__tests__/read-only-guardrails.test.ts` | **Create** | Comprehensive automated test suite: static codebase write-surface audit, ReadOnlyPrismaClient proxy tests, tool registry enforcement tests, 12 adversarial mutation prompt tests, false-positive read-only query tests, and system instruction policy tests. |

## 3. Verification Strategy

1. `npx tsc --noEmit` — Zero TypeScript errors.
2. `npm run lint` — Zero ESLint / SonarJS errors, verifying the new static read-only rule passes on `lib/ai/**` and `app/api/ai/**`.
3. `npm test` — All existing tests (including `ai-chat-api.test.ts`) + all new `read-only-guardrails.test.ts` tests pass.
4. `graphify . --update` — Sync knowledge graph AST after completion.
