# Technical Research & Architecture Decisions: SIAA-123

## 1. Context & Technical Constraints

- **Stack**: Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Supabase (PostgreSQL 15, Row Level Security, Realtime).
- **Core Domain**: Workshop Bay Queue and Work Order lifecycle in SWIFT (Motorcycle Parts POS & Inventory Management System).
- **Primary Modules**:
  - `lib/workshop/workshop-actions.ts`: Server Actions managing work order state, assignments, and caching.
  - `components/staff/workshop/workshop-queue-client.tsx`: Workshop floor queue interface for technicians.
  - `components/staff/workshop/work-order-card.tsx`: Work order queue item card displaying context-aware action buttons.
  - `components/admin/repairs/admin-repairs-client.tsx`: Admin workshop repair overview displaying live repair tracking.
  - `lib/services/service-bay-mapper.ts`: Service bay mappings, remaining duration formulas, and state machine validation.

---

## 2. Architecture Decision Records (ADRs)

### ADR-001: Claiming Retains `QUEUED` Status with Dedicated Start Step

- **Decision**: When an on-shift mechanic claims an unassigned work order, `claimWorkOrderAction` and `handleClaimJob` MUST NOT pass `autoStart: true` or optimistically transition the work order to `IN PROGRESS`. The work order MUST remain in `QUEUED` status, assigning only `mechanic_id` and `mechanic_name`.
- **Rationale**:
  - A claim action indicates that a technician is taking ownership of a ticket; it does not indicate physical work has started.
  - Starting the clock prematurely skews mechanic productivity metrics, bay utilization calculations, and elapsed repair times.
  - Once claimed, the UI transitions the primary action button from "Claim Job" to "Start Job".
- **Consequences**:
  - Technicians explicitly control when labor begins by clicking "Start Job".
  - Floor terminal UI accurately distinguishes between "Unassigned Queued", "Assigned Queued", and "In Progress".

### ADR-002: Strict Server-Side Assignment Precondition on Starting Jobs

- **Decision**: In `updateWorkshopOrderStatusAction` (and auxiliary state transition helpers), attempting to transition any work order to `IN PROGRESS` when `mechanic_id` is null or undefined MUST be rejected with HTTP/Action failure:
  `Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting`.
- **Rationale**:
  - Prevents orphaned work orders from starting without mechanic accountability.
  - Enforces defense-in-depth: even if a client bypasses UI button guards or sends direct POST requests, the server action strictly guarantees domain invariants.
- **Consequences**:
  - Zero unassigned jobs can ever be marked `IN PROGRESS`.
  - Auditing and labor attribution remain 100% reliable.

### ADR-003: Distinct UUID vs Order Number Lookup & Transparent DB Diagnostics

- **Decision**: Replace ambiguous `.or('id.eq.${orderId},order_number.eq.${orderId}')` query with explicit conditional lookup:
  - If `UUID_REGEX.test(orderId)`, query strictly by `id.eq.${orderId}`.
  - Otherwise, query by `order_number.eq.${orderId}`.
  - Log `fetchErr` and `updateErr` with detailed server console context.
  - Return the actual Supabase database error message when an update or query fails, instead of falling through to a misleading `Work order not found: <orderId>`.
- **Rationale**:
  - In PostgreSQL / PostgREST, filtering a UUID primary key column alongside an alphanumeric order number in a combined `.or()` filter can trigger type mismatch or parsing edge cases.
  - Silently returning `undefined` masks query errors (such as RLS denials, foreign key violations, or connection dropouts) as missing record errors.
- **Consequences**:
  - UUID lookup is deterministic and high-performance.
  - Developers and operators receive descriptive, actionable error logs.

### ADR-004: Supabase Realtime Channel Subscription on Admin Repairs Dashboard

- **Decision**: In `AdminRepairsClient` (or via `useExecutiveRealtime` / direct Supabase client channel subscription), subscribe to the `'operational-intelligence'` channel for `WORK_ORDER_ASSIGNED` and `WORK_ORDER_UPDATED` broadcast events, as well as `postgres_changes` on table `work_orders`.
- **Rationale**:
  - When a mechanic claims or starts a job on `/staff/work-orders`, the admin dashboard (`/admin/repairs`) must update immediately without manual browser reload.
  - When `WORK_ORDER_ASSIGNED` is received, `AdminRepairsClient` updates the mechanic name and ID for the matching order while preserving `QUEUED` status.
  - When `WORK_ORDER_UPDATED` or status changes are received, `AdminRepairsClient` updates the status (e.g. to `IN PROGRESS` or `COMPLETED`).
- **Consequences**:
  - Eliminates administrative desynchronization and duplicate dispatching.
  - Dashboard KPIs and repair list update reactively.

### ADR-005: Next.js Cache Invalidation for Admin Repairs Sub-routes

- **Decision**: Update `safeRevalidatePaths()` in `lib/workshop/workshop-actions.ts` to execute `revalidatePath('/admin/repairs')` along with `/staff/work-orders` and `/admin`.
- **Rationale**:
  - In Next.js App Router, revalidating `/admin` does not automatically purge nested dynamic subpaths like `/admin/repairs` unless explicitly designated.
- **Consequences**:
  - Navigating to `/admin/repairs` via Client-Side Navigation (`<Link>`) always pulls fresh server state.

---

## 3. Design Token & UI Conformance

- All UI states (badges, buttons, text colors, borders) MUST use SWIFT Semantic Design Tokens:
  - Neutral borders: `border-border-subtle`
  - Primary button: `bg-primary hover:bg-primary-hover text-white`
  - Muted disabled button: `bg-bg-muted text-text-muted border-border`
  - Badges: `bg-status-warning/15 text-status-warning` for `QUEUED`, `bg-status-info/15 text-status-info` for `IN PROGRESS`.
  - Zero hardcoded colors (no hex/rgb, no raw `bg-blue-600` or `text-gray-900`).
