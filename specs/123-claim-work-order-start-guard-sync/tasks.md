# Tasks: SIAA-123 - Claiming Unassigned Job Guard, Retaining Queued Status & Admin Repairs Real-Time Sync

**Input**: Design documents from `specs/123-claim-work-order-start-guard-sync/`
**Prerequisites**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/workshop-claim-guard-contracts.ts`

---

## Phase 1: Setup & Foundational Contracts

- [ ] T001 Establish validation constants, contracts, and error messages in `specs/123-claim-work-order-start-guard-sync/contracts/workshop-claim-guard-contracts.ts`.
- [ ] T002 Prepare test harness in `lib/workshop/__tests__/claim-and-start-guard.test.ts`.

---

## Phase 2: User Story 1 (P1) - Claiming Job Retains QUEUED Status

**Goal**: When a mechanic claims an unassigned work order, it assigns the technician and keeps status as `QUEUED`, updating the card button to "Start Job".

- [ ] T003 [P] [US1] Write failing test for `claimWorkOrderAction` verifying status remains `QUEUED` and mechanic is assigned in `lib/workshop/__tests__/claim-and-start-guard.test.ts`.
- [ ] T004 [US1] Update `claimWorkOrderAction` in `lib/workshop/workshop-actions.ts` to default `autoStart = false` and ensure `nextStatus` stays `QUEUED`.
- [ ] T005 [US1] Update `handleClaimJob` in `components/staff/workshop/workshop-queue-client.tsx` to set optimistic status to `"QUEUED"` and pass `autoStart = false`.
- [ ] T006 [US1] Verify `components/staff/workshop/work-order-card.tsx` conditionally reveals "Start Job" when `!isUnassigned && order.status === "QUEUED"`.

---

## Phase 3: User Story 2 (P1) - Strict Assignment Precondition on Job Start

**Goal**: Forbid any unassigned work order from transitioning to `IN PROGRESS` unless claimed or assigned.

- [ ] T007 [P] [US2] Write failing test for `updateWorkshopOrderStatusAction` asserting transition to `IN PROGRESS` without an assigned mechanic is rejected with `Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting`.
- [ ] T008 [US2] Update `fetchCurrentOrderStatusFromDb` in `lib/workshop/workshop-actions.ts` to select `mechanic_id` along with status.
- [ ] T009 [US2] Enforce start guard in `updateWorkshopOrderStatusAction` in `lib/workshop/workshop-actions.ts` rejecting unassigned transitions to `IN PROGRESS`.
- [ ] T010 [US2] Align existing test cases in `lib/workshop/__tests__/status-transition.test.ts` with the mechanic assignment precondition.

---

## Phase 4: User Story 3 (P2) - Resilient Database Querying & Diagnostics

**Goal**: Prevent false "Work order not found" errors by separating UUID vs order number queries and logging database errors.

- [ ] T011 [US3] Refactor `executeDbClaimWorkOrder` in `lib/workshop/workshop-actions.ts` to disambiguate UUID (`id.eq`) and alphanumeric (`order_number.eq`) queries.
- [ ] T012 [US3] Add descriptive `console.error` logs and return true database error reasons in `executeDbClaimWorkOrder` and `claimWorkOrderAction`.

---

## Phase 5: User Story 4 (P2) - Real-Time Admin Repairs Dashboard Synchronization

**Goal**: Synchronize floor claims and status transitions to `/admin/repairs` in real time.

- [ ] T013 [US4] Update `lib/analytics/use-executive-realtime.ts` to broadcast and listen to `WORK_ORDER_ASSIGNED` and `WORK_ORDER_UPDATED` events.
- [ ] T014 [US4] Subscribe `AdminRepairsClient` in `components/admin/repairs/admin-repairs-client.tsx` to `operational-intelligence` channel and handle assignment and status transitions.
- [ ] T015 [US4] Update KPI summary counts and reactive filter lists upon realtime assignment changes.

---

## Phase 6: User Story 5 (P3) - Cache Invalidation & Full Verification

**Goal**: Ensure Next.js App Router cache is invalidated for admin repairs and verify full test suite passes.

- [ ] T016 [US5] Add `revalidatePath('/admin/repairs')` to `safeRevalidatePaths()` in `lib/workshop/workshop-actions.ts`.
- [ ] T017 [US5] Run `npm test` and `npx tsc --noEmit` across the worktree to verify zero regressions.
