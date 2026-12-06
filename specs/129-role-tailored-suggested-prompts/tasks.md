# Implementation Tasks: Role-Tailored Suggested Prompts (SIAA-129)

**Jira Ticket**: `SIAA-129`
**Feature Branch**: `feat/SIAA-129-role-tailored-suggested-prompts`
**Spec Directory**: `specs/129-role-tailored-suggested-prompts/`

---

## Phase 1: Domain Configuration & Unit Tests (TDD)

- [ ] **T001** Write failing unit tests in `lib/ai/__tests__/suggested-prompts.test.ts` covering:
  - Exact `AI_WELCOME_MESSAGE` and `AI_SUGGESTED_PROMPTS_HEADING` copy
  - Exact 4 Cashier suggested prompts and exact 4 Admin suggested prompts matching Jira `SIAA-129`
  - Strict Cashier RBAC hygiene (zero Admin-only sales revenue, payment breakdown, cost margin, markup, or staff shift prompts)
  - Unique IDs and full compatibility with `validateAiChatRequest`
  - Pure `resolvePromptSubmission` helper rejecting blank or in-flight submissions and returning exact trimmed prompt text when idle
- [ ] **T002** Implement `lib/ai/suggested-prompts.ts` exporting `SuggestedPromptDomain`, `SuggestedPrompt`, `SuggestedPromptsByRole`, `AI_WELCOME_MESSAGE`, `AI_SUGGESTED_PROMPTS_HEADING`, `SUGGESTED_PROMPTS_BY_ROLE`, `getSuggestedPrompts(roleScope)`, and `resolvePromptSubmission`.
- [ ] **T003** Run `npm test` and confirm all `SIAA-128` and `SIAA-129` unit tests pass.

## Phase 2: UI Component & Chat Panel Integration

- [ ] **T004** Implement `components/ai/suggested-prompts.tsx` (`AiSuggestedPrompts`) rendering:
  - Empty-state welcome header with `Sparkles` badge and `AI_WELCOME_MESSAGE`
  - `"Suggested questions"` section label
  - 4 role-scoped `<button type="button">` chips with clean multi-line wrapping, SWIFT design tokens (zero hardcoded colors), keyboard focus ring, and `disabled={isLoading}`
- [ ] **T005** Update `components/ai/ai-assistant-widget.tsx` to:
  - Render `<AiSuggestedPrompts roleScope={roleScope} isLoading={isLoading} onSelectPrompt={(prompt) => void handleSend(prompt)} />` whenever `messages.length === 0`
  - Refactor `handleSend(overridePrompt?: string)` to use `resolvePromptSubmission` and an `inFlightRef` guard to prevent duplicate submissions on rapid clicks
  - Reset `inFlightRef.current = false` inside `handleNewChat` so clicking `"New Chat"` immediately restores enabled role-appropriate chips

## Phase 3: Verification, Sync & Delivery

- [ ] **T006** Run `npx tsc --noEmit`, `npm run lint`, and `npm test` inside `.worktrees/SIAA-129` and verify zero errors or warnings.
- [ ] **T007** Run Graphify sync check (`graphify . --update` if applicable) and verify no regressions in existing `SIAA-128` tests.
- [ ] **T008** Create atomic commits with `[SIAA-129]` traceability, mark tasks complete, push branch, and open Pull Request via `gh pr create`.
