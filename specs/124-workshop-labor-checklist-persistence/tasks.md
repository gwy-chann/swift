# Tasks: SIAA-124 - Workshop Diagnostic & Labor Checklist Persistence

**Input**: Design documents from `specs/124-workshop-labor-checklist-persistence/`  
**Prerequisites**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/labor-checklist-contracts.ts`

---

## Phase 1: Setup & Foundational Contracts

- [x] T001 Establish validation constants, types, and helpers in `specs/124-workshop-labor-checklist-persistence/contracts/labor-checklist-contracts.ts`.
- [x] T002 Add database migration adding `labor_tasks JSONB DEFAULT '[]'::jsonb NOT NULL` to `public.work_orders` in `supabase/migrations/20261201120000_add_labor_tasks_to_work_orders.sql`.

---

## Phase 2: User Story 1 & 2 (P1) - Backend Persistence & Decoupled Status Derivation

**Goal**: Persist labor checklist tasks to database and in-memory cache, and eliminate synthetic status-based completion overrides.

- [x] T003 [P] [US1/US2] Write unit and integration tests in `lib/workshop/__tests__/labor-tasks-persistence.test.ts` covering task persistence, non-deceptive initial state, and status transition retention.
- [x] T004 [US1/US2] Update `DbWorkOrderRow` and `mapDbRowToDetailedWorkOrder` in `lib/workshop/workshop-actions.ts` to prioritize `row.labor_tasks` and eliminate `status !== 'QUEUED'` artificial completion.
- [x] T005 [US1] Implement `updateWorkOrderLaborTasksAction(orderId, tasks)` in `lib/workshop/workshop-actions.ts` to persist `labor_tasks` to PostgreSQL and `inMemoryOrders`, broadcast `WORK_ORDER_LABOR_TASKS_UPDATED` on `operational-intelligence`, and revalidate paths.
- [x] T006 [US2] Update `updateOrderStatusInMemory` and `syncOrderStatusToDatabase` in `lib/workshop/workshop-actions.ts` to ensure status transitions preserve existing `laborTasks`.

---

## Phase 3: User Story 1 & 3 (P1/P2) - UI Persistence, Optimistic Toggles & Visual Feedback

**Goal**: Support checklist toggles in `WorkOrderDetailDrawer` with optimistic updates, visual saving/saved badges, manual Save fallback, and parent queue synchronization.

- [x] T007 [US1/US3] Update `WorkOrderDetailDrawer` in `components/staff/workshop/work-order-detail-drawer.tsx` to initialize tasks from `order.laborTasks`, wire optimistic toggles with auto-save, display saving/saved status indicator, and add manual Save action button.
- [x] T008 [US1/US3] Update `workshop-queue-client.tsx` to handle `handleUpdateLaborTasks`, optimistically update `orders` state array, invoke server action, and handle rollback on error.
- [x] T009 [US1] Handle `WORK_ORDER_LABOR_TASKS_UPDATED` realtime events in `workshop-queue-client.tsx` to sync peer terminals.

---

## Phase 4: Full Verification & Quality Gates

**Goal**: Verify all tests pass, TypeScript compiles cleanly with 0 errors, and design tokens conform to SWIFT standards.

- [x] T010 Run unit test suite (`npm test lib/workshop/__tests__/labor-tasks-persistence.test.ts`), `npx tsc --noEmit`, and `npm run lint`.
- [x] T011 Run `graphify . --update` to maintain knowledge graph accuracy.

---

## Verification Results

- `npx tsc --noEmit`: PASS (0 errors)
- `node --test lib/workshop/__tests__/labor-tasks-persistence.test.ts`: PASS (5/5 passing, 0 failures)
- `node --test lib/workshop/__tests__/claim-and-start-guard.test.ts`: PASS (8/8 passing, 0 failures)
- `npx eslint components/staff/workshop/work-order-detail-drawer.tsx lib/workshop/workshop-actions.ts components/staff/workshop/workshop-queue-client.tsx`: PASS (0 errors, 0 warnings)
