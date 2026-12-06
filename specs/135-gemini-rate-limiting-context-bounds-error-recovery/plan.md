# Technical Implementation Plan: SIAA-135

**Jira Ticket**: `SIAA-135` — `[US-08] Gemini Free-Tier Rate Limiting, Context Bounds & Error Recovery`  
**Branch**: `feat/SIAA-135-gemini-rate-limiting-context-bounds-error-recovery`

---

## 1. Architecture & File Change Map

| Layer | Action | File | Responsibility |
| :--- | :--- | :--- | :--- |
| Domain Types | Modify | `lib/ai/types.ts` | Add resilience constants (`MAX_USER_MESSAGE_LENGTH: 1000`, `MAX_CONTEXT_MESSAGES: 8`, `MAX_OUTPUT_TOKENS: 768`, `REQUEST_TIMEOUT_MS: 20_000`, rate limits), extend `AiChatErrorCode` and `AiChatErrorResponse` (`retryable`, `retryAfterSeconds`), add `AiRateLimitDecision` and `AiRateLimiter`. |
| Rate Limiter | Create | `lib/ai/rate-limiter.ts` | Pure sliding-window per-user rate limiter (`createSlidingWindowRateLimiter`, singleton `defaultAiRateLimiter`) supporting `15/min` and `150/day`, injectable clock `now()`, exact `retryAfterSeconds` calculation, and stale-entry eviction. |
| Context Bounds | Create | `lib/ai/context-bounds.ts` | Pure `truncateConversationHistory(messages, maxMessages = 8)` and `capToolPayload(payload, maxBytes = 16_384)` helpers. |
| Validation | Modify | `lib/ai/validation.ts` | Enforce `1,000`-character limit on `role === "user"` messages (and `4,000` on `assistant` history), returning clear validation messages for empty/whitespace-only and oversized messages. |
| Gemini Client | Modify | `lib/ai/gemini-client.ts` | Add `AiUpstreamBusyError` and `AiTimeoutError`, `classifyGeminiError`, `maxOutputTokens: 768`, `20s` timeout wrapper with `AbortController` + clean timer teardown, and history truncation safeguard. |
| Chat Service | Modify | `lib/ai/chat-service.ts` | Integrate `rateLimiter` (injectable via `AiChatHandlerDeps`), `truncateConversationHistory`, structured server-only error logging (`logStructuredAiError`), `Retry-After` response header on HTTP `429`, and sanitized error mapping for `429`, `503`, `504`, `502`. |
| UI Component | Modify | `components/ai/ai-assistant-widget.tsx` | Add composer character counter & inline validation hint (`1,000` char limit), structured `ClientChatErrorState` with clickable **Retry** button (re-submitting without duplicating user messages), and live `Retry-After` cooldown countdown for HTTP `429`. |
| Unit Tests | Create & Update | `lib/ai/__tests__/ai-resilience.test.ts`, `lib/ai/__tests__/ai-chat-api.test.ts` | Comprehensive TDD coverage for all 4 Gherkin scenarios + edge cases (daily limit, user isolation, tool payload cap, zero key/stack trace leakage). |

---

## 2. Boundary & Security Invariants

1. **Zero Secret Leakage**: `GEMINI_API_KEY` and raw SDK stack traces MUST NEVER appear in any HTTP response body or client state. Even `AiConfigurationError` returns a generic `"The AI assistant is currently unavailable. Please contact an administrator."` to the client while logging the specific reason server-side only.
2. **Non-Disruptive UI**: `AiAssistantWidget` catches all fetch/JSON/network errors internally; no thrown exceptions can bubble up to Admin or POS Staff pages.
3. **Zero Hardcoded Colors**: All UI states in `AiAssistantWidget` use semantic SWIFT design tokens (`bg-warning-light`, `text-warning`, `bg-danger-light`, `text-danger`, `border-border`, `bg-bg-surface`, etc.).
4. **Backward Compatibility**: Existing `SIAA-128` tests (`lib/ai/__tests__/ai-chat-api.test.ts`) continue to pass cleanly alongside the new `SIAA-135` suite.

---

## 3. Atomic Commit Plan

1. `docs(specs): [SIAA-135] add 8-artifact SpecKit specification for AI rate limiting and error recovery`
2. `feat(ai): [SIAA-135] add rate limiter, context bounds, validation limits, and sanitized Gemini error recovery`
3. `feat(ai): [SIAA-135] add composer character counter, cooldown notice, and inline retry button to AiAssistantWidget`
4. `docs(specs): [SIAA-135] mark all implementation tasks completed`
