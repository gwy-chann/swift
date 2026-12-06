# Implementation Tasks: SIAA-135

**Feature**: Gemini Free-Tier Rate Limiting, Context Bounds & Error Recovery  
**Spec Directory**: `specs/135-gemini-rate-limiting-context-bounds-error-recovery/`

---

## Phase 1: Domain Types, Contracts & Pure Resilience Modules (TDD)

- [ ] **T01** — Update `lib/ai/types.ts` with `SIAA-135` limits (`MAX_USER_MESSAGE_LENGTH: 1000`, `MAX_ASSISTANT_MESSAGE_LENGTH: 4000`, `MAX_CONTEXT_MESSAGES: 8`, `MAX_OUTPUT_TOKENS: 768`, `REQUEST_TIMEOUT_MS: 20_000`, `MAX_TOOL_PAYLOAD_BYTES: 16_384`, `RATE_LIMIT_PER_MINUTE: 15`, `RATE_LIMIT_PER_DAY: 150`), extended `AiChatErrorCode` (`RATE_LIMITED`, `AI_UPSTREAM_BUSY`, `AI_TIMEOUT`), `AiChatErrorResponse` (`retryable`, `retryAfterSeconds`), `AiRateLimitDecision`, and `AiRateLimiter`.
- [ ] **T02** — Create `lib/ai/rate-limiter.ts` implementing per-user sliding-window rate limiting (`15/min`, `150/day`) with injectable clock, `Retry-After` calculation, and stale-bucket eviction.
- [ ] **T03** — Create `lib/ai/context-bounds.ts` implementing `truncateConversationHistory(messages, maxMessages = 8)` and `capToolPayload(payload, maxBytes = 16_384)`.
- [ ] **T04** — Update `lib/ai/validation.ts` to enforce `1,000`-character limit on user messages (while preserving `4,000` for historical assistant messages) and clear validation error messages.

## Phase 2: Gemini Client & Chat Service Integration

- [ ] **T05** — Update `lib/ai/gemini-client.ts` with `AiUpstreamBusyError`, `AiTimeoutError`, `classifyGeminiError`, `maxOutputTokens: 768`, `20s` timeout wrapper (`withTimeout`), and history truncation safeguard.
- [ ] **T06** — Update `lib/ai/chat-service.ts` to wire `rateLimiter`, `truncateConversationHistory`, `Retry-After` header on HTTP `429`, structured server-only error logging, and sanitized user-facing error responses (`429`, `503`, `504`, `502`).

## Phase 3: Unit Test Suite (Red-Green-Refactor)

- [ ] **T07** — Create `lib/ai/__tests__/ai-resilience.test.ts` covering:
  - Empty / whitespace-only & `1,200`-char user message rejected with HTTP `400` without invoking Gemini.
  - Per-user sliding-window rate limiter (`15/min`, 16th -> HTTP `429` + `Retry-After`, cooldown reset, `150/day`, per-user isolation).
  - Conversation history truncation (`14`/`15` messages -> last `8` sent to Gemini) and `capToolPayload` byte cap.
  - Sanitized error responses for Gemini `429` (`RESOURCE_EXHAUSTED`), `500`, `20s` timeout, and missing `GEMINI_API_KEY` with zero leaked stack traces or keys.

## Phase 4: Chat Panel UI Resilience (`AiAssistantWidget`)

- [ ] **T08** — Update `components/ai/ai-assistant-widget.tsx` to add:
  - Composer character counter (`N / 1,000`) with warning (`>= 900`) and danger (`> 1,000`) SWIFT design tokens + inline validation hint + disabled send over limit.
  - Structured error state with clickable **Retry** button that re-submits without duplicating the user message.
  - Friendly cooldown banner for HTTP `429` reading `Retry-After` / `retryAfterSeconds` with live countdown timer.

## Phase 5: Verification, Atomic Commits & PR

- [ ] **T09** — Run `node --env-file=.env.test --experimental-strip-types --test "lib/ai/__tests__/*.test.ts"`, `npx tsc --noEmit`, `npm run lint`, and `npm test` in `.worktrees/SIAA-135`.
- [ ] **T10** — Create atomic commits following `.agents/rules/atomic-commit.md`, sync graphify if configured, push branch, and open PR via `gh pr create`.
