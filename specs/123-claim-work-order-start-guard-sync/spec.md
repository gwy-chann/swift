# Feature Specification: SIAA-123 - Claiming Unassigned Job Guard, Retaining Queued Status & Admin Repairs Real-Time Sync

**Feature Branch**: `fix/SIAA-123-claim-work-order-start-guard-sync`

**Created**: 2026-12-01

**Status**: Ready

**Input**: User description: "https://the-three-devsketeers.atlassian.net/browse/SIAA-123 fix(workshop): Claiming unassigned job fails with 'Work order not found', job start guard, and sync to admin repairs page"

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Claiming Unassigned Job Retains QUEUED Status (Priority: P1)

As an on-shift mechanic on the Workshop Floor terminal (`/staff/work-orders`),
I want to claim an unassigned work order in the queue,
So that the job is assigned to me without prematurely jumping to "IN PROGRESS" status before I am ready to begin work.

**Why this priority**:
Claiming a job indicates taking responsibility, not physical commencement of labor. Prematurely starting the job skews elapsed labor metrics, confuses shop-floor dispatch, and violates shop operational procedures.

**Independent Test**:
Can be fully tested by loading `/staff/work-orders` as an on-shift mechanic, finding an unassigned work order in `QUEUED` status, clicking "Claim Job", and asserting that the work order reflects the assigned mechanic while remaining in `QUEUED` status with the action button converting to "Start Job".

**Acceptance Scenarios**:

1. **Given** an unassigned work order exists in status `QUEUED` on `/staff/work-orders`
   **When** an on-shift mechanic clicks "Claim Job"
   **Then** the work order is successfully updated with the mechanic's ID and name
   **And** the status remains `QUEUED` (does NOT transition to `IN PROGRESS`)
   **And** the card action button dynamically changes from "Claim Job" to "Start Job"
   **And** a success toast `Job <order_number> successfully claimed!` is displayed.

2. **Given** a mechanic is NOT timed in (clocked out or on break)
   **When** they attempt to click "Claim Job"
   **Then** the action is blocked with an error toast: `You must be timed in (on shift) to claim a job. Please clock in on the punch clock.`
   **And** no database mutation occurs.

---

### User Story 2 - Strict Mechanic Assignment Precondition on Job Start (Priority: P1)

As a workshop supervisor and system auditor,
I want the system to strictly prohibit starting unassigned work orders,
So that no motorcycle repair can enter "IN PROGRESS" status without an identified mechanic accountable for the job.

**Why this priority**:
Prevents orphaned repair work, inaccurate labor charge allocation, and unauthorized job status manipulations.

**Independent Test**:
Can be fully tested by attempting to invoke `updateWorkshopOrderStatusAction` with `newStatus = 'IN PROGRESS'` on an unassigned work order (`mechanic_id` is null), asserting that the action rejects the transition with the canonical error message, and asserting that the card UI for an unassigned order NEVER presents a "Start Job" button.

**Acceptance Scenarios**:

1. **Given** an unassigned work order exists in status `QUEUED` (`mechanic_id` is null)
   **When** viewing the card on the workshop bay queue
   **Then** the card displays "Claim Job" and does NOT display "Start Job".

2. **Given** an unassigned work order exists in status `QUEUED` (`mechanic_id` is null)
   **When** an API call or server action attempts to transition the status directly to `IN PROGRESS`
   **Then** the server action rejects the request with error:
   `Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting`
   **And** the work order status remains `QUEUED` in both database and in-memory stores.

3. **Given** a work order has been claimed by or assigned to an on-shift mechanic and is in status `QUEUED`
   **When** the assigned mechanic clicks "Start Job"
   **Then** the status transitions to `IN PROGRESS`
   **And** `started_at` timestamp is recorded
   **And** card action buttons update to "Pending Parts" and "Complete".

---

### User Story 3 - Resilient Database Querying & Accurate Error Reporting (Priority: P2)

As a workshop technician and system developer,
I want database claim and lookup operations to accurately handle UUID versus order-number identifiers with detailed logging,
So that transient or schema failures return meaningful diagnostics instead of misleading "Work order not found" errors.

**Why this priority**:
False "not found" errors mislead technicians into thinking orders were deleted or never registered, causing duplicate work orders and operational delays.

**Independent Test**:
Can be fully tested by calling `claimWorkOrderAction` with UUID and order-number identifiers, simulating database errors, and confirming distinct error messages and server-side warning logs.

**Acceptance Scenarios**:

1. **Given** a valid work order UUID (e.g., `c3607c93-ee23-4e28-a2a8-98ce661c642a`)
   **When** `claimWorkOrderAction` executes
   **Then** the query resolves directly by `id` without causing PostgREST syntax errors
   **And** error objects from Supabase queries or updates are logged to the server console with descriptive context.

2. **Given** an order ID that genuinely does not exist in the database or in-memory cache
   **When** `claimWorkOrderAction` executes
   **Then** the server action returns `{ success: false, error: 'Work order not found: <orderId>' }`.

3. **Given** a database query error or update error occurs during claim
   **When** Supabase reports an error object
   **Then** the error message returned reflects the underlying database failure rather than a false "Work order not found" notice.

---

### User Story 4 - Real-Time Admin Repairs Dashboard Synchronization (Priority: P2)

As an administrator viewing the Workshop Repairs overview (`/admin/repairs`),
I want live updates when mechanics claim jobs or change job status on the floor,
So that the admin dashboard immediately reflects the assigned technician under "Queued" status without requiring a manual browser refresh.

**Why this priority**:
Ensures operational dispatchers and administrators have continuous visibility into shop floor assignments and prevents duplicate assignments from the admin console.

**Independent Test**:
Can be fully tested by loading `/admin/repairs` in one session, claiming an unassigned job on `/staff/work-orders` in another session, and observing that the admin repair card and table view update with the assigned mechanic name under `QUEUED` status in real-time.

**Acceptance Scenarios**:

1. **Given** an administrator is viewing `/admin/repairs`
   **When** a mechanic claims an unassigned work order on `/staff/work-orders`
   **Then** the admin repair card and table row update in real time to show the assigned mechanic's name
   **And** the status remains displayed as `QUEUED`
   **And** summary KPI metrics update accordingly without a full page reload.

2. **Given** an administrator is viewing `/admin/repairs`
   **When** the mechanic subsequently clicks "Start Job" on `/staff/work-orders`
   **Then** the admin repair card and table row update status from `QUEUED` to `IN PROGRESS` in real time.

---

### User Story 5 - Next.js App Router Cache Invalidation for Admin Repairs (Priority: P3)

As a system administrator navigating between admin modules,
I want changes made on the workshop floor to immediately invalidate `/admin/repairs` cache,
So that navigating to `/admin/repairs` always serves fresh server-rendered data.

**Why this priority**:
Prevents stale server-component state when users navigate using Next.js client-side link transitions.

**Independent Test**:
Verify `safeRevalidatePaths()` in `lib/workshop/workshop-actions.ts` invokes `revalidatePath('/admin/repairs')` on every status or assignment change.

**Acceptance Scenarios**:

1. **Given** a work order status or mechanic assignment is updated via server actions
   **When** `safeRevalidatePaths()` is executed
   **Then** `revalidatePath('/admin/repairs')` is called alongside `revalidatePath('/staff/work-orders')` and `revalidatePath('/admin')`.

---

## Edge Cases

- **Concurrent Mechanic Claims**: If mechanic A and mechanic B click "Claim Job" on the same unassigned work order concurrently, the first write wins; the second mechanic receives a conflict notification indicating the order is already claimed.
- **Null or Empty Mechanic ID on Start**: If a malicious client invokes `updateWorkshopOrderStatusAction(orderId, 'IN PROGRESS')` with an unassigned work order or whitespace-only mechanic ID, the backend validation guard rejects it with the canonical error.
- **Offline / Disconnected Realtime**: If Supabase Realtime WebSocket drops, the admin repairs client gracefully retains local state and allows one-click manual refresh via the Filter Bar refresh button.
- **Terminal State Protection**: Once an order reaches `COMPLETED` or `CANCELLED`, neither claiming nor status transitions are permitted.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow on-shift mechanics to claim unassigned work orders (`mechanic_id IS NULL`) in `QUEUED` status from `/staff/work-orders`.
- **FR-002**: Claiming a work order MUST assign the mechanic (`mechanic_id` and `mechanic_name`) while keeping the work order in `QUEUED` status (`autoStart = false`).
- **FR-003**: The floor terminal card UI MUST show "Claim Job" when unassigned and in `QUEUED` status, and show "Start Job" once assigned and in `QUEUED` status.
- **FR-004**: System MUST strictly reject any status transition to `IN PROGRESS` if the work order lacks an assigned mechanic, returning: `Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting`.
- **FR-005**: `claimWorkOrderAction` and `executeDbClaimWorkOrder` MUST query by `id` directly when `orderId` matches UUID format, and by `order_number` when non-UUID, logging errors explicitly and returning accurate failure causes.
- **FR-006**: System MUST broadcast `WORK_ORDER_ASSIGNED` and `WORK_ORDER_UPDATED` events over Supabase Realtime channel `operational-intelligence`.
- **FR-007**: `AdminRepairsClient` MUST subscribe to realtime updates to synchronize mechanic assignment and status transitions in real time without page reload.
- **FR-008**: `safeRevalidatePaths()` in `lib/workshop/workshop-actions.ts` MUST include `revalidatePath('/admin/repairs')`.

### Key Entities

- **WorkOrder**: Core repair job containing `id`, `order_number`, `bay_id`, `customer_name`, `vehicle_model`, `plate_number`, `service_code`, `service_name`, `mechanic_id`, `status` (`QUEUED`, `IN PROGRESS`, `PENDING_PARTS`, `COMPLETED`, `CANCELLED`), `started_at`, `completed_at`, `notes`.
- **MechanicProfile**: Staff profile with role `MECHANIC`, containing `id`, `full_name`, shift attendance status.
- **AdminMotorRepairItem**: Unified projection used by Admin Repairs dashboard tracking repair state, assigned bay, technician, and duration metrics.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of claimed work orders retain `QUEUED` status until explicitly started by the technician via "Start Job".
- **SC-002**: 0% of unassigned work orders can transition to `IN PROGRESS`; 100% of unauthorized start attempts are rejected by the server action guard.
- **SC-003**: Realtime synchronization latency between floor claim action and admin repairs display is under 500 milliseconds in normal network conditions.
- **SC-004**: 100% of automated unit and regression tests in `lib/workshop/__tests__/` and related suites pass without regression.

---

## Assumptions

- Technicians claiming jobs are logged in with role `MECHANIC` and are actively clocked in on the punch clock.
- The PostgreSQL `work_orders` table has `mechanic_id` nullable, representing unassigned status.
- Next.js Server Actions and Supabase Realtime channels operate over standard secure WebSockets.
- All UI colors strictly adhere to SWIFT Semantic Design Tokens (`lib/tokens.ts` and `app/globals.css`).
