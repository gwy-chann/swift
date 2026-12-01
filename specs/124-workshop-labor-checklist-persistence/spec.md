# Feature Specification: SIAA-124 - Workshop Diagnostic & Labor Checklist Persistence

**Feature Branch**: `fix/SIAA-124-workshop-labor-checklist-persistence`  
**Created**: 2026-12-01  
**Status**: Ready  
**Input**: Jira Issue SIAA-124: "fix(workshop): Diagnostic & labor checklist toggles do not persist while job is in progress"

---

## 1. Executive Summary & Problem Statement

In the Workshop Queue (`/staff/work-orders`) and Mechanic Floor terminal, mechanics inspecting a work order in the Work Order Detail Drawer (`WorkOrderDetailDrawer`) cannot persist changes to the "Diagnostic & Labor Checklist" while a job is in progress. Checkbox toggles are held only in ephemeral local React state and are discarded upon closing the drawer or reloading the page.

Furthermore, investigation revealed that the 1st diagnostic checklist item was never actually saved by user action—rather, the backend mock/loader hardcodes completion based on work order status (`status !== 'QUEUED'`), giving the false impression of persistence while making subsequent checklist items impossible to save.

This feature introduces true database-backed persistence for labor tasks, removes deceptive status-based completion overrides, provides seamless auto-save and manual save capabilities in the drawer UI, and ensures that status transitions (Start Job, Wait for Parts, Complete Service) preserve mechanic checklist progress.

---

## 2. User Scenarios & Testing *(mandatory)*

### User Story 1 - Persisting Checklist Task Toggles While Job Is In Progress (Priority: P1)

As an on-shift mechanic working on an active work order (`IN PROGRESS` or `PENDING_PARTS`),  
I want my checklist toggles (check/uncheck) on diagnostic and labor tasks to be persisted immediately and reliably,  
So that my inspection and repair milestones are safely recorded without being lost when I close the drawer or step away from the terminal.

**Why this priority**:  
Prevents lost diagnostic data, eliminates duplicate inspection work, and provides accountability for completed labor steps before signing off on a repair.

**Independent Test**:  
Can be fully tested by opening any active work order on `/staff/work-orders`, toggling checklist tasks (e.g. checking item 2 and item 3), closing the detail drawer, reopening the drawer, and verifying that items 2 and 3 remain checked.

**Acceptance Scenarios**:

1. **Given** an active work order in status `IN PROGRESS` or `PENDING_PARTS` on `/staff/work-orders`  
   **When** a mechanic opens the detail drawer and checks or unchecks any checklist item  
   **Then** the UI updates optimistically with immediate visual feedback  
   **And** the checklist state is persisted to the backend via auto-save (with debouncing / save status indicator) or an explicit "Save Checklist" action  
   **And** a clear indicator (e.g. "Saved" checkmark / badge) confirms persistence.

2. **Given** a mechanic has toggled tasks on an active work order  
   **When** the mechanic closes the Work Order Detail Drawer and later reopens it (or another mechanic inspects it)  
   **Then** all checked and unchecked task statuses are accurately rehydrated exactly as saved.

3. **Given** a mechanic has saved checklist progress  
   **When** the browser page is refreshed or reloaded  
   **Then** the saved checklist items remain intact and reflected in the drawer upon inspection.

---

### User Story 2 - Removal of Deceptive Status-Derived Completion Overrides (Priority: P1)

As a workshop supervisor and mechanic,  
I want checklist task completion to reflect actual user verification rather than synthetic completion derived from work order status,  
So that starting a job does not falsely mark diagnostic checks as complete unless a mechanic actually performed and checked them.

**Why this priority**:  
Hardcoding `completed: status !== 'QUEUED'` masks incomplete safety checks, distorts quality assurance compliance, and prevents accurate diagnostic tracking.

**Independent Test**:  
Can be fully tested by transitioning a newly claimed work order from `QUEUED` to `IN PROGRESS`, asserting that tasks that have not been checked by a mechanic remain unchecked, and asserting that existing saved checklist states are never overwritten by status transitions.

**Acceptance Scenarios**:

1. **Given** a work order in `QUEUED` status with uncompleted checklist items  
   **When** a mechanic clicks "Start Job" to transition to `IN PROGRESS`  
   **Then** the work order transitions to `IN PROGRESS`  
   **And** the checklist items maintain their actual saved completion state rather than being artificially overwritten to complete.

2. **Given** a work order in `IN PROGRESS` with items 1 and 2 completed and item 3 pending  
   **When** the order is transitioned to `PENDING_PARTS` or back to `IN PROGRESS`  
   **Then** items 1 and 2 remain completed, and item 3 remains pending without regression or reset.

---

### User Story 3 - Visual Feedback and Error Resilience on Checklist Mutations (Priority: P2)

As a mechanic on a busy shop floor terminal,  
I want clear, non-intrusive visual confirmation when checklist items are saving or saved, and graceful rollback if a network error occurs,  
So that I know my input is recorded and I am alerted immediately if communication fails.

**Why this priority**:  
Technicians work in noisy environments on touchscreens; clear visual feedback prevents uncertainty and accidental data loss.

**Independent Test**:  
Can be fully tested by simulating a network failure during checklist toggle and observing optimistic rollback with an error toast, and observing "Saving..." and "Saved" indicators during normal operation.

**Acceptance Scenarios**:

1. **Given** a mechanic toggles a task item in the detail drawer  
   **When** the save operation is in flight  
   **Then** a subtle status indicator displays "Saving..."  
   **When** the save finishes successfully  
   **Then** the status indicator updates to "Saved".

2. **Given** an unexpected backend or network error occurs while persisting checklist items  
   **When** the server action fails  
   **Then** the UI rolls back to the previous known state  
   **And** an error toast alerts the mechanic: `Failed to save checklist: <error message>`.

---

## 3. Functional Requirements

- **FR-1**: The system MUST store `labor_tasks` in PostgreSQL table `work_orders` as a structured JSONB array of objects conforming to `{ id: string, description: string, completed: boolean, notes?: string, completed_at?: string }`.
- **FR-2**: The system MUST provide a Server Action `updateWorkOrderLaborTasksAction(orderId: string, tasks: WorkOrderLaborTask[])` that validates the order identifier, updates the database, updates the in-memory fallback cache, and triggers cache revalidation.
- **FR-3**: In `mapDbRowToDetailedWorkOrder`, the system MUST prioritize persisted `row.labor_tasks` from the database. If absent or empty, it MUST initialize standard default tasks without synthesizing task completion based on `status !== 'QUEUED'`.
- **FR-4**: In `WorkOrderDetailDrawer`, the checklist MUST initialize its state from `order.laborTasks` when opened or when the order changes.
- **FR-5**: In `WorkOrderDetailDrawer`, toggling any task MUST trigger an optimistic state update and persist the updated tasks list to the server.
- **FR-6**: The drawer MUST provide clear visual status indication ("Saving...", "Saved", or an explicit "Save Checklist" action button) for user confidence.
- **FR-7**: The parent `workshop-queue-client.tsx` MUST synchronize the updated `laborTasks` into the local `orders` state array so that closing and reopening the drawer or switching tabs preserves the state without requiring a full page refresh.
- **FR-8**: Status transition actions (`updateWorkshopOrderStatusAction`) MUST preserve existing `laborTasks` in both database and in-memory caches and MUST NOT wipe out or overwrite task completion states upon status changes.

---

## 4. Key Entities & Data Schema

### Entity: WorkOrderLaborTask
- `id` (string, required): Unique identifier within the work order checklist (e.g. `'1'`, `'2'`, `'3'`).
- `description` (string, required): Human-readable task description (e.g. `'Initial diagnostic & safety check'`).
- `completed` (boolean, required): Whether the task has been finished and verified by the mechanic.
- `notes` (string, optional): Mechanic field notes or diagnostic findings.
- `completed_at` (string ISO timestamp, optional): When the task was marked completed.

### Invariants:
1. `completed` is strictly controlled by explicit mechanic toggle or task update, never synthetically derived from `work_orders.status`.
2. Existing tasks are never lost on status transitions.
3. Every active work order contains at least the standard service diagnostic checklist tasks.

---

## 5. Success Criteria (Technology-Agnostic)

1. **Persistence Reliability**: 100% of checklist toggles performed by mechanics on active work orders remain preserved across drawer open/close cycles and page reloads.
2. **Zero False Positives**: New work orders in `IN PROGRESS` status start with 0 tasks artificially marked complete unless a mechanic actually checked them.
3. **Response Time**: UI responds immediately (< 50ms) via optimistic updates, and persistence completes in < 500ms under standard network conditions.
4. **Data Integrity**: Lifecycle status transitions (`QUEUED` -> `IN PROGRESS` -> `PENDING_PARTS` -> `COMPLETED`) experience zero data loss or resetting of saved checklist items.
