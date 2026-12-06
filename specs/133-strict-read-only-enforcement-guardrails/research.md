# Technical Research: Strict Read-Only Enforcement & Action-Refusal Guardrails (SIAA-133)

## 1. Stack & Existing Architecture Audit

- **Framework**: Next.js 16.3.8 (App Router), TypeScript 5, Node native test runner (`node --env-file=.env.test --experimental-strip-types --test`).
- **AI SDK**: `@google/genai` v3.7.0 (`GoogleGenAI`, `FunctionDeclaration`, `Type`, `Tool`).
- **ORM / Database**: Prisma (`lib/prisma.ts` lazy singleton `getPrismaClient()` returning `PrismaClient | null`) + Supabase (`lib/supabase/server.ts`).
- **Linter**: ESLint 9 flat config (`eslint.config.mjs`) with `eslint-config-next/core-web-vitals`, `eslint-config-next/typescript`, and `eslint-plugin-sonarjs`.
- **Existing AI Modules (from SIAA-128)**:
  - `app/api/ai/chat/route.ts` — Thin Next.js route handler delegating to `handleAiChatPost`.
  - `lib/ai/chat-service.ts` — Orchestrates Auth/RBAC -> Payload Validation -> Gemini generation with DI (`AiChatHandlerDeps`).
  - `lib/ai/gemini-client.ts` — Builds system instruction and calls `ai.models.generateContent`.
  - `lib/ai/auth-guard.ts` — Supabase + Prisma read-only profile lookup (`findUnique` / `.select()`).
  - `lib/ai/validation.ts` — Payload shape & length validation.
  - `lib/ai/types.ts` — Shared contracts.

## 2. Architectural Decisions

### Decision 1: Defense-in-Depth 4-Layer Read-Only Enforcement
Relying solely on LLM system prompts is insufficient for enterprise auditability. We enforce read-only guarantees across four independent layers:
1. **Static Lint Layer (`eslint.config.mjs`)**: Scoped flat-config rule over `lib/ai/**/*.ts` and `app/api/ai/**/*.ts` (ignoring `__tests__`) forbidding Prisma write method calls and mutating Server Action imports.
2. **Runtime Proxy Layer (`lib/ai/tools.ts`)**: `createReadOnlyPrismaClient` wraps any Prisma client instance in an ES `Proxy` that allows ONLY `["findMany", "findFirst", "findUnique", "count", "aggregate", "groupBy"]` on model delegates and throws `ReadOnlyViolationError` on any other method (`create`, `update`, `upsert`, `delete`, `deleteMany`, `updateMany`, `$executeRaw`, `$executeRawUnsafe`, `$transaction`, etc.).
3. **Deterministic Pre-Flight Guardrail (`lib/ai/action-refusal.ts`)**: Detects explicit mutation intents before invoking Gemini, returning a deterministic polite refusal with exact SWIFT route pointers, ensuring zero DB writes and zero wasted LLM tokens even against adversarial mutation prompts.
4. **LLM System Prompt Layer (`lib/ai/gemini-client.ts`)**: Reinforces the read-only identity and full SWIFT route guidance table so indirect or conversational mutation requests are also refused cleanly.

### Decision 2: Forward-Compatible Tool Registry for SIAA-130, SIAA-131, SIAA-132
- `SIAA-133` blocks `SIAA-130`, `SIAA-131`, and `SIAA-132`.
- By exposing a clean `registerReadOnlyTool`, `getRegisteredReadOnlyTools`, `getGeminiToolDeclarations`, and `executeReadOnlyTool` API in `lib/ai/tools.ts`, downstream stories can each register their domain read-only tools in one place without modifying the core read-only enforcement or Gemini tool-call loop.
- The Gemini tool-call loop in `lib/ai/gemini-client.ts` caps tool-call iterations at `MAX_TOOL_CALL_ROUNDS = 4` to prevent runaway loops and always injects the `ReadOnlyPrismaClient` proxy into tool execution context.

### Decision 3: Verified SWIFT Route Map
Verified against `app/admin/*` and `app/staff/*`:
- Inventory: `/admin/inventory`
- MotoMatcher / Fitment: `/admin/motomatcher` (Admin), `/staff/compat` (Cashier)
- Labor & Pricing Rates: `/admin/rates`
- Users & Staff Accounts: `/admin/users`
- POS / Checkout / Discounts: `/admin/pos` (Admin), `/staff/pos` (Cashier)
- Transaction / Receipt History: `/admin/history` (Admin), `/staff/history` (Cashier)
- Clock / Attendance: `/admin/attendance` (Admin), `/staff/clock` (Cashier)
- Reports / Workshop Overview: `/admin/reports`

### Decision 4: SonarJS & Complexity Compliance
- Keep regexes simple and non-backtracking (ReDoS-safe) to satisfy `eslint-plugin-sonarjs`.
- Decompose intent classification into a clean declarative rule table (`ACTION_REFUSAL_RULES`) to keep cognitive complexity low.
