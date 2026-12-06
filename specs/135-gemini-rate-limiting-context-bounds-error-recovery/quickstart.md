# Quickstart & Verification Guide: SIAA-135

## 1. Run Unit Tests

From `swift/.worktrees/SIAA-135`:

```bash
# Run AI assistant tests (SIAA-128 + SIAA-135)
node --env-file=.env.test --experimental-strip-types --test "lib/ai/__tests__/*.test.ts"

# Run full test suite
npm test

# Type-check & lint
npx tsc --noEmit
npm run lint
```

---

## 2. Manual Verification Walkthrough

### Scenario 1 — Empty or Oversized Message Rejected
1. Open the floating **Ask SWIFT AI** panel in Admin or Cashier Staff view.
2. Type spaces only -> **Send** button remains disabled.
3. Paste `900+` characters -> character counter appears in warning styling (`900 / 1,000`).
4. Paste `1,200` characters -> counter turns red (`1,200 / 1,000`), inline hint shows `"Message exceeds the 1,000-character limit."`, and **Send** is disabled.
5. Direct `POST /api/ai/chat` with `1,200` chars returns HTTP `400` (`INVALID_REQUEST`) without invoking Gemini.

### Scenario 2 — Per-User Rate Limit Enforced
1. Send 15 valid requests within 60 seconds as the same authenticated user.
2. On the 16th request, `POST /api/ai/chat` returns HTTP `429` with `Retry-After` header and `code: "RATE_LIMITED"`.
3. Chat panel displays a friendly warning cooldown banner with a live countdown (`Retry in Xs`) and re-enables **Retry** once the cooldown reaches `0`.

### Scenario 3 — Upstream Gemini 429 or Timeout Recovery
1. When Gemini returns `429` (`RESOURCE_EXHAUSTED`) or exceeds the `20s` timeout, the server returns `"The AI assistant is temporarily busy. Please try again in a moment."` with `retryable: true`.
2. Chat panel renders the error banner with a clickable **Retry** button and zero stack traces or API keys.
3. Clicking **Retry** re-sends the last question without duplicating the user bubble.
4. Underlying POS / Admin controls remain responsive throughout.

### Scenario 4 — Long Session History Truncation
1. In a session with 14+ messages, send message 15.
2. Server truncates the array to the last `8` messages before calling Gemini, keeping token consumption bounded.
