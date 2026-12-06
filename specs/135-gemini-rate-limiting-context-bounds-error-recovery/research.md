# Technical Research: SIAA-135 Gemini Free-Tier Rate Limiting, Context Bounds & Error Recovery

## 1. Existing Architecture Baseline (`SIAA-128`)

The SWIFT AI Assistant was introduced in `SIAA-128` with a clean layered architecture:

| Layer | File | Current State |
| :--- | :--- | :--- |
| API Route | `app/api/ai/chat/route.ts` | Delegates directly to `handleAiChatPost(request)` (`force-dynamic`) |
| Handler / Orchestrator | `lib/ai/chat-service.ts` | Auth -> JSON parse -> `validateAiChatRequest` -> `generateGeminiReply` |
| Auth Guard | `lib/ai/auth-guard.ts` | `evaluateAiChatAccess` (401/403 Active Admin/Cashier) + `resolveAiChatAuth` |
| Validation | `lib/ai/validation.ts` | `MAX_MESSAGES = 40`, `MAX_MESSAGE_LENGTH = 4000` (applied uniformly to user & assistant) |
| Gemini Client | `lib/ai/gemini-client.ts` | `@google/genai` `ai.models.generateContent`, no `maxOutputTokens`, no timeout, no 429 classification |
| Types | `lib/ai/types.ts` | `AiChatErrorCode`, `AiChatErrorResponse`, `AI_CHAT_LIMITS` |
| Floating Widget | `components/ai/ai-assistant-widget.tsx` | Inline `errorMessage` banner with no Retry button, no cooldown countdown, no character counter |
| Tests | `lib/ai/__tests__/ai-chat-api.test.ts` | 16 passing unit tests using `node:test` with `--experimental-strip-types` |

---

## 2. Key Technical Decisions

### Decision 1: Separate User vs. Assistant Message Length Limits
- **Problem**: Setting a flat `1,000` char limit on *all* messages in `messages[]` would reject valid multi-turn conversations whenever a previous Gemini reply (`maxOutputTokens: 768` ≈ 2,500–3,000 chars) is sent back in history.
- **Decision**: Enforce `MAX_USER_MESSAGE_LENGTH = 1000` on all `role === "user"` messages and `MAX_ASSISTANT_MESSAGE_LENGTH = 4000` on `role === "assistant"` history messages.
- **Outcome**: Satisfies Scenario 1 (1,200-char user input -> HTTP 400) while keeping multi-turn sessions rock solid.

### Decision 2: Order of Middleware Guards in `handleAiChatPost`
1. **Authentication & RBAC** (`401`/`403`) — ensures we have a verified `userId` and prevents unauthenticated abuse.
2. **JSON Parse & Input Validation** (`400`) — rejects empty or >1,000-char messages before consuming user rate-limit quota or calling Gemini.
3. **Per-User Sliding-Window Rate Limiter** (`429` + `Retry-After`) — protects Gemini free-tier RPM/RPD quotas per authenticated `userId`.
4. **Context Bounds Truncation** — slices `messages` to the most recent `8` messages (`MAX_CONTEXT_MESSAGES = 8`).
5. **Bounded Gemini Invocation** (`maxOutputTokens: 768`, `timeoutMs: 20_000`) — prevents runaway token output and hanging connections.
6. **Sanitized Error Classification & Structured Server Logging** — maps `AiConfigurationError`, `AiUpstreamBusyError` (429 / `RESOURCE_EXHAUSTED`), `AiTimeoutError`, and generic `5xx` errors to safe JSON responses.

### Decision 3: In-Memory Sliding-Window Rate Limiter with Clock Injection
- Next.js App Router API routes run in a Node.js server process. An in-memory `Map<string, number[]>` storing UTC epoch timestamps per `userId` gives exact sliding-window semantics for both `60s` (15 req/min) and `24h` (150 req/day) windows with zero external dependencies.
- To prevent memory leaks, expired timestamps (>24h) are pruned on every check, and a cap (`MAX_TRACKED_USERS = 1000`) evicts stale entries when exceeded.
- Exposing a `createSlidingWindowRateLimiter(options)` factory with injectable `now: () => number` allows deterministic unit tests without `setTimeout` sleeps.

### Decision 4: `@google/genai` Error & Timeout Handling
- The `@google/genai` SDK throws errors that may carry `status: 429`, `code: 429`, or message text containing `RESOURCE_EXHAUSTED` / `429` / `quota`.
- A dedicated pure classifier `classifyGeminiError(err)` inspects status codes and message patterns without leaking raw error objects to clients.
- Timeout enforcement wraps the SDK call in a `Promise.race` with a `20_000 ms` timer and passes `abortSignal` (if supported via `config.abortSignal`) while always clearing the timer in `finally` to avoid dangling Node timers in tests.

### Decision 5: Retry UX Without Message Duplication
- In `AiAssistantWidget`, when a request fails after appending `userMessage` to `messages`, we retain `userMessage` in the thread and store `lastFailedMessages` (or simply retry sending the current `messages` array whose last entry is already the user's message!).
- This avoids duplicating the user bubble on retry and keeps the conversation thread clean.
- When `response.status === 429`, parse `Retry-After` header (fallback to `payload.retryAfterSeconds`) and run a `1s` interval timer to show `Retry in Xs` until cooldown expires.

### Decision 6: Node `--experimental-strip-types` Compatibility
- All modules under `lib/ai/` MUST use explicit `.ts` relative import extensions (e.g., `import { ... } from "./types.ts";`) and `import type` for type-only imports so `npm test` (`node --experimental-strip-types --test`) runs directly without a build step.
