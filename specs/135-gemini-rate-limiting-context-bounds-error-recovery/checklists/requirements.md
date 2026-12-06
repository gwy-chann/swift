# Requirements Quality Checklist: SIAA-135

**Feature**: Gemini Free-Tier Rate Limiting, Context Bounds & Error Recovery  
**Spec**: [spec.md](./spec.md)

---

## 1. Functional Completeness
- [x] Empty and whitespace-only user messages rejected with HTTP `400` before calling Gemini.
- [x] User messages exceeding `1,000` characters rejected with HTTP `400` before calling Gemini.
- [x] Composer displays character counter / inline validation hint when approaching or exceeding `1,000` characters.
- [x] Server-side sliding-window rate limiter keyed by authenticated `userId` enforces `15` req/min and `150` req/day.
- [x] Rate-limited responses return HTTP `429` with `Retry-After` header and friendly cooldown message without calling Gemini.
- [x] Conversation history sent to Gemini is truncated to the most recent `8` messages (4 user/assistant pairs).
- [x] DB tool payload size cap utility (`capToolPayload`) bounds payload size before Gemini invocation.
- [x] Gemini client configures `maxOutputTokens: 768` and `20s` (`20,000 ms`) request timeout.
- [x] Upstream Gemini `429` (`RESOURCE_EXHAUSTED`), `5xx`, timeout, and missing `GEMINI_API_KEY` errors are caught server-side.
- [x] Structured error details are logged server-side only; client receives sanitized messages with zero stack traces or API keys.
- [x] Upstream `429` and timeout return `"The AI assistant is temporarily busy. Please try again in a moment."` with a clickable **Retry** button in the chat panel.
- [x] Underlying POS and Admin pages remain unaffected by AI errors.

## 2. SWIFT Design Tokens & Tailwind CSS v4 Compliance
- [x] Zero hardcoded hex, RGB, or HSL color values in `AiAssistantWidget`.
- [x] Rate-limit warning banner uses semantic tokens (`bg-warning-light`, `text-warning`, `border-warning/30`).
- [x] Error banner uses semantic tokens (`bg-danger-light`, `text-danger`, `border-danger/30`).
- [x] Character counter uses semantic tokens (`text-text-muted`, `text-warning`, `text-danger`).
- [x] All Tailwind utilities follow Tailwind CSS v4 canonical syntax.

## 3. Accessibility (WCAG 2.1 AA)
- [x] Error and rate-limit banners use `role="alert"` for immediate screen-reader announcement.
- [x] **Retry** button has accessible text/label, disabled state during cooldown/loading, and visible focus ring (`focus-visible:ring-2 focus-visible:ring-border-focus`).
- [x] Composer character limit hint uses `aria-live="polite"` and `aria-invalid` on the textarea when over limit.

## 4. Testability & Verification
- [x] Unit tests cover empty/oversized (`1,200` char) validation and HTTP `400` response.
- [x] Unit tests cover sliding-window rate limiter (15/min allow, 16th -> 429 + `Retry-After`, window expiry, 150/day limit, per-user isolation).
- [x] Unit tests cover history truncation (14/15 messages -> last 8 sent to Gemini) and `capToolPayload`.
- [x] Unit tests cover sanitized error responses for Gemini `429` (`RESOURCE_EXHAUSTED`), `500`, `20s` timeout, and missing `GEMINI_API_KEY` (asserting zero key/stack trace leakage).
- [x] `npx tsc --noEmit`, `npm run lint`, and `npm test` pass with zero errors.
