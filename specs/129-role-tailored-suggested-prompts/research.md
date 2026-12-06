# Technical Research: Role-Tailored Suggested Prompts (SIAA-129)

**Jira Ticket**: `SIAA-129`
**Date**: 2026-12-06

---

## 1. Existing Foundation (`SIAA-128`)

Inspection of `main` (commit `ed39e76`) confirms `SIAA-128` is fully merged and provides:

- **`lib/ai/types.ts`**: Defines `AiRoleScope = "admin" | "cashier"`, `AiChatMessage`, `ClientChatMessage`, `AiChatRequest`, `AiChatResponse`, and `AiChatErrorResponse`.
- **`components/ai/ai-assistant-widget.tsx`**: Client component accepting `readonly roleScope: AiRoleScope`, already mounted in:
  - `app/admin/layout.tsx` (passes `roleScope="admin"` for authenticated active admins)
  - `app/staff/layout.tsx` (passes `roleScope="cashier"` for authenticated active cashiers, or `"admin"` when an admin views `/staff`)
- **Current Empty State** (`ai-assistant-widget.tsx` lines 242–253): Renders a static `"Ask SWIFT AI"` placeholder whenever `messages.length === 0`.
- **Current Submission Handler** (`handleSend`, lines 99–164): Reads `input.trim()`, appends a `ClientChatMessage`, calls `POST /api/ai/chat` with `AbortController`, displays a typing indicator (`isLoading`), and appends the assistant reply or inline error banner.

---

## 2. Architectural Decisions

### Decision 1: Typed Role-Indexed Prompt Registry (`lib/ai/suggested-prompts.ts`)
- Store the welcome greeting (`AI_WELCOME_MESSAGE`), section label (`AI_SUGGESTED_PROMPTS_HEADING`), and curated prompt arrays in `lib/ai/suggested-prompts.ts`.
- Index prompts via `SUGGESTED_PROMPTS_BY_ROLE: Readonly<Record<AiRoleScope, readonly SuggestedPrompt[]>>` so TypeScript guarantees exhaustive coverage of every `AiRoleScope` (`"admin" | "cashier"`).
- Export a pure selector `getSuggestedPrompts(roleScope: AiRoleScope): readonly SuggestedPrompt[]` for clean consumption by UI components and unit tests.
- Annotate each prompt with a `domain` tag (`"inventory" | "fitment" | "workshop" | "sales" | "pricing" | "shifts"`) to document alignment with `SIAA-130`, `SIAA-131`, and `SIAA-132`.

### Decision 2: Reusable Empty-State Component (`components/ai/suggested-prompts.tsx`)
- Extract the empty-state welcome header and clickable chip list into `components/ai/suggested-prompts.tsx` (`AiSuggestedPrompts`) to keep `AiAssistantWidget` modular and maintainable.
- Render each chip as a full-width `<button type="button">` with a subtle leading icon/chevron or sparkle cue, wrapping multi-line text cleanly (`text-left whitespace-normal break-words leading-snug`), and respecting `disabled={isLoading}`.

### Decision 3: Unified Single-Flight Submission Path in `AiAssistantWidget`
- Generalize `handleSend` to `sendMessage(overridePrompt?: string)`:
  - Resolves `const rawText = typeof overridePrompt === "string" ? overridePrompt : input;`.
  - Guards against concurrent submissions with both `isLoading` state and an `inFlightRef` (`useRef<boolean>(false)`) so rapid double-clicks on a chip before React commits the next render cannot dispatch duplicate `POST /api/ai/chat` requests.
  - Clears `input` only when submitting from the composer (or clears it consistently when a chip is clicked so the composer starts clean for follow-up questions — clearing `input` on send is standard UX and keeps the composer uncluttered).
  - Reuses the exact existing `AbortController`, typing indicator, auto-scroll, and inline error handling logic.
- `handleNewChat` already aborts the active `AbortController`, resets `messages` to `[]`, clears `errorMessage`, resets `isLoading` to `false`, and focuses the textarea. Also reset `inFlightRef.current = false` inside `handleNewChat` so the user can immediately click a prompt chip after clicking `"New Chat"`.

### Decision 4: Testing Strategy (`node:test` + `--experimental-strip-types`)
- The repository test runner (`npm test`) executes `node --env-file=.env.test --experimental-strip-types --test --test-concurrency=1 "lib/**/__tests__/*.test.ts"`.
- Place unit tests in `lib/ai/__tests__/suggested-prompts.test.ts` covering:
  - Exact welcome message copy
  - Exact 4 prompts for `cashier` and exact 4 prompts for `admin`
  - Strict role-scope isolation (no Admin-only financial/markup/shift terms in Cashier prompts)
  - Unique IDs, non-empty trimmed text, valid within `AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH`
  - Every suggested prompt passes `validateAiChatRequest` cleanly when sent as a user message
  - `resolveSuggestedPromptDispatch` pure helper (or single-flight guard helper) rejects empty/in-flight submissions and returns the exact prompt string when idle.

### Decision 5: Tailwind CSS v4 & Design Tokens
- Follow `.agents/rules/tailwind-v4.md` (canonical utilities, no legacy `bg-gradient-to-*`, no arbitrary hex/rgb colors).
- Use `bg-bg-card`, `hover:bg-bg-hover`, `border-border`, `hover:border-primary-border`, `text-text-primary`, `text-text-secondary`, `text-text-muted`, `bg-primary-light`, `text-primary`, and `focus-visible:ring-border-focus`.
