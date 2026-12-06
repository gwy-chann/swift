# Technical Implementation Plan: Role-Tailored Suggested Prompts (SIAA-129)

**Jira Ticket**: `SIAA-129`
**Branch**: `feat/SIAA-129-role-tailored-suggested-prompts`

---

## 1. Architecture & Component Boundary Mapping

| Layer | File | Responsibility |
| :--- | :--- | :--- |
| **Domain Config** | `lib/ai/suggested-prompts.ts` (New) | Typed `SuggestedPrompt` model, `AI_WELCOME_MESSAGE`, `AI_SUGGESTED_PROMPTS_HEADING`, `SUGGESTED_PROMPTS_BY_ROLE` indexed by `AiRoleScope`, `getSuggestedPrompts(roleScope)`, and pure `resolvePromptSubmission(params)` helper for single-flight input resolution. |
| **Unit Tests** | `lib/ai/__tests__/suggested-prompts.test.ts` (New) | TDD unit tests verifying welcome copy, 4 prompts per role, exact Jira prompt strings, zero Admin-only leakage in Cashier prompts, payload validation compatibility (`validateAiChatRequest`), and single-flight submission helper behavior. |
| **UI Component** | `components/ai/suggested-prompts.tsx` (New) | Accessible empty-state component rendering the SWIFT AI icon, `AI_WELCOME_MESSAGE`, `"Suggested questions"` heading, and 4 keyboard-focusable `<button type="button">` chips styled with SWIFT design tokens. |
| **Chat Widget** | `components/ai/ai-assistant-widget.tsx` (Modified) | Replace static empty-state placeholder with `<AiSuggestedPrompts />` when `messages.length === 0`; refactor `handleSend` to accept an optional `overridePrompt?: string` with `inFlightRef` double-submit guard; reset `inFlightRef` on `handleNewChat`. |

---

## 2. Design Token & Styling Mapping

| UI Element | Tailwind v4 Semantic Classes |
| :--- | :--- |
| Welcome icon badge | `h-9 w-9 rounded-full bg-primary-light text-primary border border-primary-border` |
| Welcome greeting text | `text-xs text-text-primary leading-relaxed` |
| `"Suggested questions"` heading | `text-[11px] font-semibold uppercase tracking-wide text-text-muted` |
| Prompt chip button | `w-full text-left rounded-lg border border-border bg-bg-card px-3 py-2 text-xs text-text-primary leading-snug whitespace-normal break-words transition-colors hover:bg-bg-hover hover:border-primary-border disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus` |
| Chip leading icon | `w-3.5 h-3.5 text-primary shrink-0 mt-0.5` |

Zero hardcoded hex/rgb values; full Light and Dark mode parity inherited from `app/globals.css`.

---

## 3. TDD Execution Plan

1. **Red**: Author `lib/ai/__tests__/suggested-prompts.test.ts` testing `AI_WELCOME_MESSAGE`, `getSuggestedPrompts("cashier")`, `getSuggestedPrompts("admin")`, RBAC keyword hygiene, `validateAiChatRequest` compatibility, and `resolvePromptSubmission`. Run `npm test` to confirm red failure before implementation.
2. **Green**: Implement `lib/ai/suggested-prompts.ts` and re-run `npm test` until all tests pass.
3. **UI Integration**: Implement `components/ai/suggested-prompts.tsx` and wire it into `components/ai/ai-assistant-widget.tsx` with single-flight `handleSend(overridePrompt?: string)` and `inFlightRef` guard.
4. **Verify**: Run `npx tsc --noEmit`, `npm run lint`, and `npm test`.
5. **Commit Atomically**: Follow `.agents/rules/atomic-commit.md` (Unit 1: specs, Unit 2: domain config & unit tests, Unit 3: UI component & widget integration, Unit 4: tasks completion).
