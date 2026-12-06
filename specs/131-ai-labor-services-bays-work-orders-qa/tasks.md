# Implementation Tasks — SIAA-131

## Phase 1: Specification & Contracts
- [x] T001 Author `spec.md`, `research.md`, `data-model.md`, `contracts/workshop-ai-tools.ts`, `checklists/requirements.md`, `plan.md`, `quickstart.md`, and `tasks.md` under `specs/131-ai-labor-services-bays-work-orders-qa/`.

## Phase 2: Read-Only Workshop Grounding Tools
- [x] T002 Create `lib/ai/workshop-tools.ts` with `lookup_labor_services` (default `active: true`, Admin-only `includeInactive`), `get_service_bay_availability` (ordered bays, aggregate status counts, linked active work orders), and `lookup_work_orders` (orderNumber/plateNumber/customerName/status/serviceCode/query lookup with strict `mechanic: { select: { fullName: true } }` projection).
- [x] T003 Wire `ensureWorkshopReadOnlyToolsRegistered()` and `capToolPayload` bounding into `lib/ai/gemini-client.ts`, and update `buildSwiftSystemInstruction` with concise workshop tool-grounding and not-found rules.

## Phase 3: Test-Driven Verification
- [x] T004 Create `lib/ai/__tests__/workshop-tools.test.ts` covering all 4 Gherkin acceptance scenarios, Prisma query argument assertions (`active: true` default, `mechanic: { select: { fullName: true } }`), Cashier vs Admin `includeInactive` boundary, seeded data bay status counts & work order lookups, and `handleAiChatPost` non-blocking pass-through.

## Phase 4: Quality Gates & Delivery
- [x] T005 Run all AI test suites, `npx tsc --noEmit`, `npm run lint`, and verify zero regressions in SIAA-133 static write audit.
- [x] T006 Run Graphify incremental sync (`graphify . --update`), create atomic commits with `[SIAA-131]`, push branch, and open PR.
