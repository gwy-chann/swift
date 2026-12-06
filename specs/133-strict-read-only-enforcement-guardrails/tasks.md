# Implementation Tasks: SIAA-133

## Phase 1: Specification & Static Tooling Guard
- [x] T001 Provision isolated Git worktree `.worktrees/SIAA-133` on `feat/SIAA-133-strict-read-only-enforcement-guardrails`
- [x] T002 Author all 8 canonical SpecKit artifacts in `specs/133-strict-read-only-enforcement-guardrails/`
- [x] T003 Add static ESLint read-only guardrails to `eslint.config.mjs` targeting `lib/ai/**/*.ts` and `app/api/ai/**/*.ts`

## Phase 2: Read-Only Tool Registry & Action-Refusal Guardrail
- [x] T004 Create `lib/ai/tools.ts` with `ReadOnlyViolationError`, `createReadOnlyPrismaClient` Proxy, and centralized read-only tool registry API
- [x] T005 Create `lib/ai/action-refusal.ts` with deterministic mutation-intent detector and role-aware SWIFT route guidance
- [x] T006 Update `lib/ai/gemini-client.ts` with expanded read-only system instructions and bounded read-only tool-calling execution loop
- [x] T007 Update `lib/ai/chat-service.ts` to run pre-flight `evaluateActionRefusal` before Gemini invocation and pass `userId` to `generateReply`

## Phase 3: Verification & Adversarial Testing
- [x] T008 Create `lib/ai/__tests__/read-only-guardrails.test.ts` covering static write-surface audit, Prisma proxy enforcement, tool registry validation, 12 adversarial mutation prompts, and read-only false-positive checks
- [x] T009 Run `npx tsc --noEmit`, `npm run lint`, and `npm test` to confirm all checks pass
- [x] T010 Run `graphify . --update` to sync knowledge graph
- [x] T011 Commit atomically by architectural layer and open Pull Request with Jira `SIAA-133` traceability
