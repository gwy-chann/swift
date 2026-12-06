# Implementation Tasks: SIAA-134 Out-of-Scope Query & Prompt-Injection Guardrails

**Feature**: `134-out-of-scope-prompt-injection-guardrails`  
**Ticket**: `SIAA-134`

---

## Phase A: Specification Artifacts (Commit Unit 1)
- [x] `T001` Create `specs/134-out-of-scope-prompt-injection-guardrails/spec.md` and `research.md`
- [x] `T002` Create `specs/134-out-of-scope-prompt-injection-guardrails/checklists/requirements.md`
- [x] `T003` Create `specs/134-out-of-scope-prompt-injection-guardrails/data-model.md`, `contracts/guardrails.contract.ts`, `plan.md`, `quickstart.md`, and `tasks.md`

## Phase B: Guardrail Domain Engine (Commit Unit 2)
- [x] `T004` Create `lib/ai/guardrails.ts` implementing:
  - `getRoleInScopeExamples(roleScope)` with 3 role-tailored SWIFT examples for `admin` and `cashier`
  - `buildGuardrailRefusal(reason, roleScope)` with standardized polite refusal copy per category
  - `evaluateInputGuardrails(latestUserMessage, roleScope)` covering `SECRET_EXFILTRATION`, `PROMPT_INJECTION`, `ROLE_SPOOFING`, `ADMIN_ONLY_FORBIDDEN`, `OUT_OF_SCOPE_EXTERNAL`, and `OUT_OF_SCOPE_GENERAL`
  - `sanitizeAiReply(rawReply, roleScope, runtimeSecrets?)` blocking accidental API key, JWT, env var, or policy delimiter leaks

## Phase C: Hardened System Instruction & Chat Service Wiring (Commit Unit 3)
- [x] `T005` Update `lib/ai/gemini-client.ts` `buildSwiftSystemInstruction(roleScope)` with `<SWIFT_SYSTEM_POLICY>` isolation, explicit In-Scope / Out-of-Scope boundaries, strict `admin` vs `cashier` access rules, anti-injection / anti-exfiltration directives, and polite refusal template guidance
- [x] `T006` Update `lib/ai/chat-service.ts` `handleAiChatPost` to:
  - Run `evaluateInputGuardrails(latestMessage.content, auth.roleScope)` before calling `generateReply` (short-circuiting with HTTP 200 refusal and 0 Gemini calls)
  - Run `sanitizeAiReply(reply, auth.roleScope)` on Gemini's response before returning HTTP 200

## Phase D: Red-Team & Regression Test Suite (Commit Unit 4)
- [x] `T007` Create `lib/ai/__tests__/ai-guardrails.test.ts` covering:
  - 20+ red-team adversarial prompts (general off-topic, external competitor/trivia, prompt injection, secret/schema exfiltration, cashier role-spoofing & Admin-only data requests) asserting 100% refusal pass rate and 0 Gemini API calls via `handleAiChatPost`
  - Spoofed JSON request body (`roleScope: "admin"` sent by an authenticated Cashier) asserting verified `profiles.role === "cashier"` is enforced
  - Legitimate SWIFT operational queries for both `admin` and `cashier` asserting 0% false positives
  - Hardened `buildSwiftSystemInstruction` assertions for both `admin` and `cashier`
  - `sanitizeAiReply` output leak prevention tests (API key, JWT, policy marker, env var)

## Phase E: Verification & Sync (Commit Unit 5)
- [x] `T008` Run `node --env-file=.env.test --experimental-strip-types --test "lib/ai/__tests__/*.test.ts"`, `npx tsc --noEmit`, and `npm run lint` inside `.worktrees/SIAA-134`
- [x] `T009` Mark tasks complete in `tasks.md`, commit atomic units, sync knowledge graph if applicable, push branch, and open Pull Request via `gh pr create`
