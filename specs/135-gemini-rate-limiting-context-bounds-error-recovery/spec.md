# Feature Specification: Gemini Free-Tier Rate Limiting, Context Bounds & Error Recovery

**Feature Branch**: `feat/SIAA-135-gemini-rate-limiting-context-bounds-error-recovery`  
**Jira Ticket**: [SIAA-135](https://the-three-devsketeers.atlassian.net/browse/SIAA-135) (Epic: SIAA-127 — SWIFT Read-Only AI Assistant)  
**Created**: 2026-12-06  
**Status**: Approved for Implementation  

---

## 1. User Story (Mike Cohn Format)

**As an** Admin or Cashier using the AI assistant during busy shop hours,  
**I want** graceful rate-limit protection, bounded context usage, and clear error recovery if the Gemini free tier is busy or unreachable,  
**So that** our free API quota is protected from accidental exhaustion and temporary AI errors never disrupt POS or Admin screens.

---

## 2. Dependencies & Scope Boundaries

- **Blocked By**: `SIAA-128` (Core AI Chat Shell & API Route — Done)
- **Relates To**: `SIAA-134` (Out-of-Scope Query & Prompt-Injection Guardrails)
- **In Scope**:
  - Server-side and client-side input validation (reject empty/whitespace-only and `> 1,000` character user messages before invoking Gemini).
  - Server-side per-user sliding-window rate limiter keyed by authenticated `userId` (`15` req/min, `150` req/day) returning HTTP `429` with `Retry-After` header.
  - Bounded context window: truncate conversation history sent to Gemini to the most recent `8` messages (4 user/assistant pairs), provide a reusable DB tool payload size cap utility (`16 KB`), configure `maxOutputTokens: 768`, and enforce a `20s` upstream request timeout.
  - Safe error classification and recovery: catch Gemini `429` (`RESOURCE_EXHAUSTED`), `5xx`, timeout, and missing `GEMINI_API_KEY` errors server-side; log structured telemetry on the server only; return sanitized user-facing error responses with a clickable inline **Retry** button (and cooldown timer for `429`) in `AiAssistantWidget`.
- **Out of Scope**:
  - Distributed Redis rate-limiting store (in-memory sliding window with automatic stale-key eviction is sufficient for single-instance / free-tier deployment; interface allows future swap).
  - Out-of-scope topic/prompt-injection classification (`SIAA-134`).

---

## 3. Functional Requirements & Business Invariants

### FR-01: Input Length & Empty Message Validation
- **Server (`POST /api/ai/chat`)**:
  - Reject empty or whitespace-only messages with HTTP `400` (`code: "INVALID_REQUEST"`) before rate-limit consumption or Gemini invocation.
  - Reject user messages whose trimmed length exceeds `1,000` characters with HTTP `400` (`code: "INVALID_REQUEST"`) and a clear validation message.
  - Retain up to `4,000` characters for historical `assistant` messages in the payload so prior AI replies do not break follow-up turns.
- **Client (`AiAssistantWidget`)**:
  - Display a character counter (`N / 1,000`) in the composer footer when approaching the limit (`>= 750` chars), transitioning to warning styling (`text-warning`) at `>= 900` chars and danger styling (`text-danger`) with an inline validation hint when `> 1,000` chars.
  - Disable the Send button when input is empty/whitespace-only or exceeds `1,000` characters.

### FR-02: Per-User Sliding-Window Rate Limiting
- Keyed by authenticated `userId` resolved from Supabase Auth (`auth.userId`).
- Enforces two sliding windows simultaneously:
  - **Per-Minute Window**: maximum `15` requests per rolling `60,000 ms` (60 seconds).
  - **Per-Day Window**: maximum `150` requests per rolling `86,400,000 ms` (24 hours).
- When either window is exceeded:
  - Do **not** invoke Gemini.
  - Return HTTP `429` with `Retry-After: <integer seconds>` header (minimum `1` second).
  - Return JSON `{ error: string, code: "RATE_LIMITED", retryable: true, retryAfterSeconds: number }`.
- Invalid requests (HTTP `400`) and unauthorized requests (`401`/`403`) do **not** consume a user's rate-limit quota.
- Memory hygiene: expired timestamps are pruned on every check and inactive user buckets are evicted to prevent unbounded memory growth.

### FR-03: Context Window, Tool Payload & Output Caps
- **History Truncation**: Before calling Gemini, slice validated `messages` to the most recent `8` messages (4 user/assistant pairs). If truncation leaves an `assistant` message as the first element, preserve the most recent `8` messages (ensuring the final message is always the latest `user` message).
- **DB Tool Payload Cap**: Provide `capToolPayload(payload, maxBytes = 16_384)` to bound serialized DB tool payloads sent to Gemini so large inventory/sales queries cannot blow the token budget.
- **Output Token Cap**: Pass `maxOutputTokens: 768` in Gemini `generateContent` config.
- **Request Timeout**: Enforce a `20,000 ms` (20-second) timeout around Gemini generation using `AbortController` + timer race; reject with `AiTimeoutError` when exceeded and clear timers cleanly.

### FR-04: Safe Error Classification, Structured Logging & UI Recovery
- Classify upstream errors server-side:
  - Missing `GEMINI_API_KEY` (`AiConfigurationError`) -> HTTP `503`, `code: "AI_NOT_CONFIGURED"`, `retryable: false`, sanitized message (`"The AI assistant is currently unavailable. Please contact an administrator."` — never exposes `GEMINI_API_KEY`).
  - Upstream Gemini `429` / `RESOURCE_EXHAUSTED` (`AiUpstreamBusyError`) -> HTTP `503`, `code: "AI_UPSTREAM_BUSY"`, `retryable: true`, message: `"The AI assistant is temporarily busy. Please try again in a moment."`.
  - Upstream Timeout (`AiTimeoutError`, >20s) -> HTTP `504`, `code: "AI_TIMEOUT"`, `retryable: true`, message: `"The AI assistant is temporarily busy. Please try again in a moment."`.
  - Upstream `5xx` or unexpected SDK error -> HTTP `502`, `code: "AI_UPSTREAM_ERROR"`, `retryable: true`, message: `"The AI assistant is temporarily unavailable. Please try again in a moment."`.
- **Server-Only Structured Logging**: Emit a structured JSON log entry (`event`, `code`, `status`, `userId`, `roleScope`, `durationMs`, `reason`) via `console.error` — strictly omitting `GEMINI_API_KEY`, auth cookies, and raw tokens.
- **Client UI Recovery (`AiAssistantWidget`)**:
  - Display sanitized error message in an accessible `role="alert"` banner using SWIFT design tokens (`bg-danger-light`, `text-danger`, `border-danger/30`, or `bg-warning-light`, `text-warning`, `border-warning/30` for rate-limit cooldowns).
  - Show a clickable **Retry** button for retryable errors (`RATE_LIMITED`, `AI_UPSTREAM_BUSY`, `AI_TIMEOUT`, `AI_UPSTREAM_ERROR`, network errors).
  - Clicking **Retry** re-submits the existing conversation thread **without** duplicating the last user message.
  - For HTTP `429` (`RATE_LIMITED`), display a live countdown (`Retry in Xs`) based on `Retry-After` / `retryAfterSeconds` and automatically re-enable the **Retry** button when the countdown reaches `0`.
  - All errors remain strictly isolated within `AiAssistantWidget`; underlying POS and Admin screens stay fully interactive.

---

## 4. Detailed Acceptance Criteria (Gherkin)

### Scenario 1 — Empty or oversized message rejected
```gherkin
Given I submit an empty message or a message with 1,200 characters
When it reaches POST /api/ai/chat
Then the server returns HTTP 400 with a clear validation message without calling the Gemini API
```

### Scenario 2 — Per-user rate limit enforced
```gherkin
Given a user sends 16 requests within 60 seconds
When the 16th request arrives
Then the server returns HTTP 429 with Retry-After and the UI displays a friendly cooldown notice without hitting Gemini
```

### Scenario 3 — Upstream Gemini 429 or timeout recovery
```gherkin
Given Google Gemini API returns 429 or times out after 20 seconds
When I submit a question
Then the chat panel shows "The AI assistant is temporarily busy. Please try again in a moment." with a clickable "Retry" button, zero raw stack traces or keys are shown, and the underlying POS/Admin page remains unaffected
```

### Scenario 4 — Long session history truncation
```gherkin
Given a chat session has 14 messages
When I send message 15
Then only the most recent 8 messages plus fresh server-side DB tool results are sent to Gemini, keeping token consumption bounded
```

---

## 5. Non-Functional Requirements

- **SWIFT Design Tokens**: Zero hardcoded hex/RGB colors in UI components; exclusively use semantic Tailwind CSS v4 tokens (`bg-warning-light`, `text-warning`, `bg-danger-light`, `text-danger`, `bg-bg-surface`, `text-text-muted`, etc.).
- **Accessibility (WCAG 2.1 AA)**: Error banners use `role="alert"`, retry button has clear accessible label and `focus-visible:ring-2 focus-visible:ring-border-focus`, character counter is announced via `aria-live="polite"` when approaching/exceeding limit.
- **Testability**: All time-dependent behaviors (sliding-window rate limiter, timeout wrapper) accept injectable clocks/dependencies for deterministic, fast unit tests under `node --test`.
