# Feature Specification: Role-Tailored Suggested Prompts on Chat Open

**Jira Ticket**: `SIAA-129` (Parent Epic: `SIAA-127` — SWIFT Read-Only AI Assistant (Google Gemini API))
**Feature Branch**: `feat/SIAA-129-role-tailored-suggested-prompts`
**Spec Directory**: `specs/129-role-tailored-suggested-prompts/`
**Status**: In Progress

---

## 1. User Story

> **As an** Admin or Cashier opening the AI assistant for the first time in a session,
> **I want to** see a curated set of clickable suggested questions tailored to my role,
> **so that** I immediately understand what I can ask and can trigger common operational lookups with a single click.

---

## 2. Dependencies & Scope Boundaries

- **Blocked By**: `SIAA-128` (Floating Lower-Right AI Assistant Launcher & Chat Panel) — **Merged on `main`**.
- **Relates To**: `SIAA-130`, `SIAA-131`, `SIAA-132` (each suggested prompt maps directly to a supported domain query).

### In Scope
- Empty-state welcome header displayed inside `AiAssistantWidget` whenever `messages.length === 0`.
- Typed constant configuration module `lib/ai/suggested-prompts.ts` indexed by `AiRoleScope` (`"admin" | "cashier"`), exporting the exact curated 4-prompt set per role, welcome message copy, and selector helper.
- Dedicated, accessible UI component `components/ai/suggested-prompts.tsx` rendering the welcome header, `"Suggested questions"` heading, and 4 keyboard-focusable `<button type="button">` chips styled with SWIFT design tokens (Light & Dark mode, zero hardcoded hex/rgb).
- One-click immediate prompt submission in `components/ai/ai-assistant-widget.tsx` without requiring an extra Enter press, immediately collapsing the empty-state chips and preventing double submission while a request is in flight.
- Automatic restoration of the role-appropriate welcome header and suggested prompt chips whenever the user clicks `"New Chat"`.
- Unit tests validating role scoping, prompt copy integrity, Admin-only exclusion from Cashier prompts, and single-flight dispatch guard invariants.

### Out of Scope
- Live database tool-calling execution for domain queries (`SIAA-130`–`SIAA-132`).
- Persisting chat history or user-customized prompts in PostgreSQL/Supabase.
- Changing RBAC visibility rules or `/api/ai/chat` authentication contracts established in `SIAA-128`.

---

## 3. Functional & UI/UX Requirements

### FR-01: Empty-State Welcome Header
- Displayed inside the chat thread container whenever `messages.length === 0`.
- Displays the exact concise greeting:
  > `Hi! I'm SWIFT AI — a read-only assistant grounded in SWIFT's live data. Ask me anything about our shop records:`
- Followed by a clearly labeled `"Suggested questions"` section containing the 4 role-tailored prompt buttons.
- Disappears immediately once `messages.length > 0`.

### FR-02: Role-Tailored Prompt Sets (`lib/ai/suggested-prompts.ts`)
- Indexed strictly by `AiRoleScope` (`"admin" | "cashier"`).
- **Cashier Suggested Prompts (4 chips)**:
  1. `"Which brake pads fit a Honda Click 125i?"`
  2. `"Which service bays are currently available?"`
  3. `"What are the active labor services and rates?"`
  4. `"Which products are currently low in stock or out of stock?"`
  - **Invariant**: None of the Cashier prompts may request Admin-only data (e.g., store-wide sales revenue, payment-method totals, profit/cost margins, markup rules, or staff shift attendance).
- **Admin Suggested Prompts (4 chips)**:
  1. `"Which products are currently below their minimum stock threshold?"`
  2. `"Summarize today's sales transactions by payment method."`
  3. `"What are the current retail, wholesale, and aftermarket markup rules?"`
  4. `"Which staff members are currently clocked in on shift?"`

### FR-03: One-Click Submission & Double-Submission Prevention
- Clicking any suggested prompt chip dispatches the exact prompt text immediately to `/api/ai/chat` (no extra Enter press required).
- The clicked prompt appears immediately as the first user message bubble in the thread, causing the empty-state welcome header and chips to collapse.
- Chips are disabled (`disabled={isLoading}`) and guarded against rapid double-click (via an in-flight ref guard) so concurrent duplicate requests cannot be triggered.
- If the user had typed draft text in the composer before clicking a chip, clicking a chip dispatches the chip's exact prompt text cleanly without corrupting it with draft text.

### FR-04: New Chat Restoration
- Clicking `"New Chat"` aborts any in-flight request, clears `messages` back to `[]`, clears errors, and immediately restores the empty-state welcome header and the 4 role-appropriate suggested prompt chips.

### FR-05: Accessibility & SWIFT Design System Compliance
- Each chip is a native keyboard-focusable `<button type="button">` with clear focus-visible rings (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus`).
- Multi-line prompt labels wrap cleanly (`text-left whitespace-normal break-words leading-snug`) within the 400px desktop and responsive mobile chat panel without horizontal overflow.
- Strictly uses semantic SWIFT CSS/Tailwind v4 design tokens (`bg-bg-card`, `hover:bg-bg-hover`, `border-border`, `hover:border-primary-border`, `text-text-primary`, `text-text-secondary`, `text-text-muted`, `bg-primary-light`, `text-primary`) with zero hardcoded hex/rgb colors.

---

## 4. Acceptance Criteria (Gherkin)

### Scenario 1 — Cashier sees Cashier-scoped prompts on open
- **Given** I am logged in as a `cashier` and have no messages in the chat session (`messages.length === 0`)
- **When** I click the lower-right circular AI icon
- **Then** I see the read-only welcome message (`"Hi! I'm SWIFT AI — a read-only assistant grounded in SWIFT's live data. Ask me anything about our shop records:"`) and 4 cashier-specific suggested prompt buttons
- **And** none of the prompts ask for Admin-only data (such as store-wide revenue, cost margins, markup rules, or staff shifts).

### Scenario 2 — Admin sees Admin-scoped prompts on open
- **Given** I am logged in as an `admin` and have no messages in the chat session (`messages.length === 0`)
- **When** I open the chat panel
- **Then** I see the 4 admin-specific suggested prompt buttons covering low-stock alerts, today's sales summary, pricing markup rules, and active staff shifts.

### Scenario 3 — One-click prompt submission
- **Given** the suggested prompt chips are displayed
- **When** I click any chip
- **Then** its exact text immediately appears as my user message, the suggested prompt section collapses, chips cannot be double-submitted while in flight, and the assistant begins answering.

### Scenario 4 — Restoring prompts on New Chat
- **Given** I have an ongoing chat conversation (`messages.length > 0`)
- **When** I click `"New Chat"`
- **Then** the message list clears (`messages.length === 0`) and the role-appropriate suggested prompt chips reappear.

---

## 5. Business Invariants & Verification

1. **Single Source of Truth**: Prompt configurations live in `lib/ai/suggested-prompts.ts`, typed as `Record<AiRoleScope, readonly SuggestedPrompt[]>`.
2. **RBAC Prompt Hygiene**: Automated unit tests assert exact counts (4 per role), exact prompt copy, unique IDs, and zero Admin-only financial/HR keywords in Cashier prompts.
3. **Domain Readiness**: Every prompt corresponds 1-to-1 with planned domain tool queries in `SIAA-130` (inventory/fitment), `SIAA-131` (service bays/labor services), and `SIAA-132` (sales summary/markup rules/active shifts).
