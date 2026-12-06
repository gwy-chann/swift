# Requirements Quality Checklist: Role-Tailored Suggested Prompts (SIAA-129)

**Purpose**: Validate specification completeness, role-scoping hygiene, accessibility, and SWIFT design system alignment before planning and implementation.

---

## 1. Functional Completeness
- [x] Empty-state welcome header is explicitly triggered when `messages.length === 0`.
- [x] Welcome greeting text matches Jira `SIAA-129` verbatim: `"Hi! I'm SWIFT AI — a read-only assistant grounded in SWIFT's live data. Ask me anything about our shop records:"`.
- [x] `"Suggested questions"` section label is explicitly specified.
- [x] All 4 Cashier suggested prompts match Jira `SIAA-129` verbatim.
- [x] All 4 Admin suggested prompts match Jira `SIAA-129` verbatim.
- [x] One-click chip submission immediately dispatches the prompt without requiring an extra Enter press.
- [x] Empty-state welcome header and chips collapse immediately once `messages.length > 0`.
- [x] Clicking `"New Chat"` clears messages and restores the role-appropriate suggested prompt chips.

## 2. Role Scoping & Security Hygiene
- [x] Cashier prompts contain zero Admin-only queries (no store-wide sales revenue, payment breakdowns, cost margins, markup rules, or staff shift attendance).
- [x] Prompt configuration is exhaustively typed by `AiRoleScope` (`"admin" | "cashier"`).
- [x] Double-submission is prevented both via `disabled={isLoading}` and an in-flight ref guard.
- [x] Existing `SIAA-128` RBAC route guards and layout visibility guards remain untouched.

## 3. Accessibility (WCAG 2.1 AA) & Responsive Layout
- [x] Every prompt chip is a native keyboard-focusable `<button type="button">`.
- [x] Visible focus indicator uses `focus-visible:ring-2 focus-visible:ring-border-focus`.
- [x] Multi-line prompt labels wrap cleanly (`text-left whitespace-normal break-words`) inside both 400px desktop and narrow mobile panels without horizontal clipping.
- [x] Sufficient contrast in both Light and Dark themes via semantic tokens.

## 4. SWIFT Design System & Engineering Standards
- [x] Zero hardcoded hex or RGB colors (`#...`, `rgb(...)`); 100% SWIFT semantic tokens.
- [x] Tailwind CSS v4 canonical utilities only.
- [x] Clean separation of typed prompt data (`lib/ai/suggested-prompts.ts`), UI presentation (`components/ai/suggested-prompts.tsx`), and chat state orchestration (`components/ai/ai-assistant-widget.tsx`).
- [x] Automated unit tests cover all role prompt invariants and payload compatibility.
