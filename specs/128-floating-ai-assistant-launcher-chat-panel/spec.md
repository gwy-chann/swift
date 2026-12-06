# Feature Specification: Floating Lower-Right AI Assistant Launcher & Chat Panel (Admin & Cashier)

**Jira Ticket**: `SIAA-128` (Parent Epic: `SIAA-127` — SWIFT Read-Only AI Assistant (Google Gemini API))
**Feature Branch**: `feat/SIAA-128-floating-ai-assistant-launcher`
**Spec Directory**: `specs/128-floating-ai-assistant-launcher-chat-panel/`
**Status**: In Progress

---

## 1. User Story

> **As an** authenticated Admin or Cashier using SWIFT,
> **I want to** click a persistent circular AI assistant icon in the lower-right corner of the screen to open a non-blocking chat panel,
> **so that** I can ask questions about SWIFT system data from any Admin or Cashier page without leaving my active POS or management workflow.

---

## 2. Dependencies & Scope Boundaries

- **Blocked By**: None (Foundation story for Epic `SIAA-127`)
- **Blocks**:
  - `SIAA-129` (Suggested Prompts)
  - `SIAA-130` (Inventory/Fitment Q&A)
  - `SIAA-131` (Services/Bays/Work Orders Q&A)
  - `SIAA-132` (Sales/Pricing/Shifts Q&A)
  - `SIAA-133` (Read-Only Guardrails)
  - `SIAA-134` (Out-of-Scope Guardrails)
  - `SIAA-135` (Rate Limiting & Error Recovery)

### In Scope (v1 Foundation)
- Persistent circular floating action button (FAB) anchored in the lower-right corner across `/admin/*` and `/staff/*` for eligible roles (`admin`, `cashier`).
- Non-blocking slide-up/popover chat panel with header (`SWIFT AI Assistant`, visible `Read-Only` badge, `New Chat` reset button, Close `X` button).
- Client-side React state conversation thread (no database persistence in v1) with user/assistant bubble differentiation, safe lightweight Markdown formatting (bold, inline code, bullet lists, numbered lists, structured tables/key-value lines), auto-scrolling, and typing/loading indicator.
- Keyboard-friendly composer (`Enter` to send, `Shift+Enter` for newline, `Escape` to close panel, Send disabled when blank or request in flight).
- Server-side `POST /api/ai/chat` route powered by Google Gemini API (`@google/genai`) with server-only `GEMINI_API_KEY` and configurable `GEMINI_MODEL` (default `gemini-2.5-flash`).
- Strict server-side authentication & RBAC enforcement: Supabase `auth.getUser()` + `Profile.role` and `Profile.status` check; HTTP `401` for unauthenticated, HTTP `403` for inactive/suspended or disallowed roles (`mechanic`, `inventory_clerk`, `staff`).
- Zero overlap with POS checkout primary CTA button (`/staff/pos`) and open modals (`z-50`).
- Full Light & Dark mode support strictly via SWIFT design tokens (`app/globals.css`, zero hardcoded hex/rgb).

### Out of Scope (Deferred to Dependent Stories)
- Persistent chat history in PostgreSQL/Supabase.
- Live database tool-calling for inventory/fitment/work orders/sales (`SIAA-130`–`SIAA-132`).
- Suggested prompt chips (`SIAA-129`).
- Advanced rate limiting & retry backoff policies (`SIAA-135`).

---

## 3. Functional & UI/UX Requirements

### FR-01: Floating Launcher (FAB)
- Circular icon button anchored at lower-right (`fixed bottom-5 right-5`, 52px–56px diameter via `h-14 w-14`, `rounded-full`, high-contrast elevation `shadow-lg`, `bg-primary text-text-light hover:bg-primary-hover`).
- Displays a `lucide-react` sparkle/bot icon (`Sparkles` when closed, `X` or subtle active state when open).
- Accessibility attributes: `aria-label="Open SWIFT AI Assistant"` (or `"Close SWIFT AI Assistant"` when expanded), `aria-expanded`, `title="Ask SWIFT AI"` tooltip.
- Hidden during print (`print:hidden`) so thermal receipts remain completely clean.
- Stacking context: `z-40` so it floats above standard page content and topbars while remaining cleanly beneath SWIFT modals (`z-50`).

### FR-02: Chat Panel / Drawer
- Opens smoothly above the lower-right FAB without navigating away from the active page.
- Desktop sizing: `w-[390px] sm:w-[410px]` (~380px–420px wide), `max-h-[70vh]`, `rounded-xl`, `border border-border bg-bg-surface shadow-lg`.
- Mobile sizing: responsive near-full-width bottom sheet (`inset-x-3 bottom-20 w-auto sm:inset-x-auto sm:right-5`).
- Header contains:
  - Title: `SWIFT AI Assistant`
  - Visible `Read-Only` badge (semantic token styling, e.g., `bg-info-light text-info border-info/30`)
  - `New Chat` reset button (clears message history and error state, returns to empty welcome state)
  - Close (`X`) button with `aria-label="Close AI Assistant panel"`

### FR-03: Composer & Message Thread
- Auto-scrolls to newest message when messages are appended or while loading.
- Distinct visual styling for `user` messages (right-aligned, `bg-primary text-text-light`) vs. `assistant` messages (left-aligned, `bg-bg-muted text-text-primary border border-border`).
- Lightweight Markdown rendering for assistant responses supporting headings, bold (`**text**`), inline code (`` `SKU-001` ``), bulleted/numbered lists, and Markdown tables for structured data (SKUs, prices, schedules).
- Animated typing/loading indicator while awaiting Gemini response.
- Textarea composer:
  - `Enter` (without `Shift`) submits the message.
  - `Shift+Enter` inserts a newline.
  - `Escape` closes the chat panel (listener active whenever panel is open).
  - Send button and textarea submission disabled when trimmed input is empty or a request is in flight.
- Clear inline error banner if `/api/ai/chat` returns an error (401/403/500/503/network), without losing the user's conversation context.

### FR-04: Mount Locations & Non-Obstruction
- Mounted in `app/admin/layout.tsx` when `session.isAuthenticated && !session.isInactive && session.role === "admin"`.
- Mounted in `app/staff/layout.tsx` when `session.isAuthenticated && !session.isInactive && (effectiveRole === "cashier" || effectiveRole === "admin")`.
- Never rendered on `/login`, `/`, `/manual`, `/staff/pos/scanner`, or any public route.
- On `/staff/pos`, the workspace provides bottom clearance (`pb-16` / adjusted container height) so the `Complete Sale` primary CTA button in `HybridCartPane` is never obstructed by the lower-right FAB.

### FR-05: Backend API (`POST /api/ai/chat`) & Auth/RBAC
- Endpoint: `POST /api/ai/chat` (`app/api/ai/chat/route.ts`).
- SDK & Model: `@google/genai` using server-only `process.env.GEMINI_API_KEY` (never `NEXT_PUBLIC_*`) and `process.env.GEMINI_MODEL || "gemini-2.5-flash"`.
- Authentication & RBAC:
  1. Verify Supabase session via `createClient().auth.getUser()` (and support SWIFT's authenticated session resolution when checking profile).
  2. If unauthenticated (no valid user), return HTTP `401 Unauthorized`.
  3. Fetch `Profile.role` and `Profile.status` from Supabase/Prisma (`profiles` table) by user ID.
  4. Allow **ONLY** profiles where `status === "Active"` (case-insensitive check normalized to `"Active"`) AND `role` is in `["admin", "cashier"]`.
  5. Otherwise return HTTP `403 Forbidden`.
- Request JSON contract:
  - `{ messages: Array<{ role: "user" | "assistant", content: string }> }`
  - Must validate non-empty `messages` array, valid roles, non-empty trimmed content, and reasonable message/length bounds. Return HTTP `400 Bad Request` on invalid payloads.
- Response JSON contract:
  - `{ reply: string, roleScope: "admin" | "cashier" }`
- System prompt establishes SWIFT Read-Only AI Assistant persona, role scope (`admin` vs `cashier`), and strict read-only posture (no mutations, concise structured responses).

---

## 4. Acceptance Criteria (Gherkin)

### Scenario 1 — Admin sees and uses lower-right FAB
```gherkin
Given I am logged in as an active admin on /admin/inventory
When the page loads
Then I see the circular AI assistant button in the lower-right corner
And clicking it opens the chat panel with a "Read-Only" badge without navigating away from /admin/inventory
```

### Scenario 2 — Cashier sees and uses lower-right FAB
```gherkin
Given I am logged in as an active cashier on /staff/pos
When the page loads
Then I see the circular AI assistant button in the lower-right corner positioned so it does not obstruct the POS checkout button
And clicking it opens the chat panel
```

### Scenario 3 — Unauthenticated or unauthorized user blocked
```gherkin
Given I am on /login OR logged in with an inactive account or disallowed role (mechanic, inventory_clerk, staff)
When I view the UI or send POST /api/ai/chat
Then the circular FAB is not rendered
And the API returns HTTP 401 (unauthenticated) or 403 (forbidden)
```

### Scenario 4 — Sending a message & loading state
```gherkin
Given the chat panel is open
When I type a question and press Enter (or click Send)
Then my message appears immediately in the thread
And the input/Send button disables with a typing indicator while waiting
And the Gemini response renders cleanly in the thread
```

### Scenario 5 — Resetting and closing the panel
```gherkin
Given an open chat panel with prior messages
When I click "New Chat"
Then the conversation history resets cleanly
And when I click Close (X) or press Escape
Then the panel closes back into the lower-right circular icon
```

---

## 5. Business Invariants & Non-Functional Requirements

1. **Zero Secret Leakage**: `GEMINI_API_KEY` must only be referenced in server-only modules (`lib/ai/*`, `app/api/ai/chat/route.ts`) and must never appear in any client bundle (`"use client"` files or `.next/static/`).
2. **Design Token Compliance**: Zero hardcoded hex/rgb values in new components; exclusively use SWIFT Tailwind v4 semantic utilities (`bg-primary`, `bg-bg-surface`, `bg-bg-muted`, `text-text-primary`, `border-border`, `bg-info-light`, `text-info`, etc.).
3. **Accessibility (WCAG 2.1 AA)**: Proper ARIA labels, `role="dialog"`, `aria-live="polite"` on message thread, visible focus rings (`focus-visible:ring-2 focus-visible:ring-border-focus`), keyboard-only operation (`Tab`, `Enter`, `Shift+Enter`, `Escape`).
4. **Testability**: Pure auth/RBAC gate, request validation, and Gemini client invocation must support dependency injection so Node's native test runner (`npm test`) verifies `401`, `403`, `400`, `503`, and `200` flows deterministically without hitting live external APIs.
