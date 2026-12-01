# Technical Research & Architecture Decisions: SIAA-124

## 1. Context & Technical Constraints

- **Stack**: Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Supabase (PostgreSQL 15, Row Level Security, Realtime).
- **Core Domain**: Workshop Bay Queue, Work Order lifecycle, and Diagnostic Checklist in SWIFT (Motorcycle Parts POS & Inventory Management System).
- **Primary Modules**:
  - `lib/workshop/workshop-actions.ts`: Server Actions managing work order state, assignments, and labor task mutations.
  - `components/staff/workshop/work-order-detail-drawer.tsx`: Slide-over drawer presenting work order details, diagnostic checklist, and parts requirements.
  - `components/staff/workshop/workshop-queue-client.tsx`: Workshop floor queue interface for technicians and supervisors.
  - `lib/types/workshop.ts`: Domain models including `WorkOrderLaborTask` and `DetailedWorkOrder`.
  - `supabase/migrations/`: PostgreSQL schema migrations for `work_orders`.

---

## 2. Architecture Decision Records (ADRs)

### ADR-001: JSONB Persistence for Labor Tasks on `work_orders` Table

- **Decision**: Add a `labor_tasks JSONB DEFAULT '[]'::jsonb NOT NULL` column to `public.work_orders`.
- **Rationale**:
  - The checklist items for a work order are bounded (typically 3-10 tasks per job) and tightly coupled to the work order document.
  - Storing tasks as JSONB avoids excessive relational join overhead and complex cascade deletion logic while allowing arbitrary task counts, completion timestamps, and mechanic notes.
  - A GIN index on `labor_tasks` can be added if searching tasks by keyword becomes necessary in the future, but direct row reads are indexed by primary key `id`.
  - PostgreSQL JSONB offers sub-millisecond atomic updates:
    ```sql
    ALTER TABLE public.work_orders 
    ADD COLUMN IF NOT EXISTS labor_tasks JSONB DEFAULT '[]'::jsonb NOT NULL;
    ```
- **Consequences**:
  - Fast, atomic read and write operations.
  - Clean TypeScript typing mapping directly between `WorkOrderLaborTask[]` and JSONB.

---

### ADR-002: Decoupling Checklist Task Completion from Work Order Lifecycle Status

- **Decision**: Remove the synthetic completion logic in `mapDbRowToDetailedWorkOrder` (`lib/workshop/workshop-actions.ts`):
  ```typescript
  // REMOVE:
  // { id: '1', description: 'Initial diagnostic & safety check', completed: status !== 'QUEUED' },
  // { id: '2', description: 'Execute scheduled repair service', completed: status === 'COMPLETED' },
  // { id: '3', description: 'Post-service road test & inspection', completed: status === 'COMPLETED' },
  ```
  Instead, populate `laborTasks` directly from the database row (`row.labor_tasks`), falling back to `mockMatch?.laborTasks`, or initializing default uncompleted tasks if the array is empty:
  ```typescript
  const defaultTasks: WorkOrderLaborTask[] = [
    { id: '1', description: 'Initial diagnostic & safety check', completed: false },
    { id: '2', description: 'Execute scheduled repair service', completed: false },
    { id: '3', description: 'Post-service road test & inspection', completed: false },
  ];
  ```
- **Rationale**:
  - The previous code gave the illusion that task 1 was completed upon starting the job, but it was purely hardcoded and could never be unchecked or modified.
  - In real workshop operations, an inspection task must be checked off by the mechanic only after the physical inspection has occurred.
- **Consequences**:
  - Real, accurate audit trail of mechanic checklist activity.
  - Starting a job does not falsely sign off safety checks.

---

### ADR-003: Dual-Mode Persistence: Optimistic Auto-Save with Save Status Indicator

- **Decision**: In `WorkOrderDetailDrawer`, provide immediate optimistic state updating on task toggle, coupled with debounced auto-save to the backend and a visual saving indicator (`Saved` checkmark / `Saving...` spinner). In addition, maintain a manual "Save Checklist" action button when dirty changes exist, giving mechanics explicit control.
- **Rationale**:
  - Shop floor terminals can be high-latency or subject to intermittent touch interaction.
  - Auto-save on toggle ensures that closing the drawer immediately does not drop toggles.
  - Visual status feedback ("Saved", "Saving...") reassures mechanics that their work was recorded.
  - If a save fails, the UI rolls back gracefully and displays an error toast.
- **Consequences**:
  - Zero lost input even if the mechanic abruptly dismisses the drawer or navigates away.
  - High perceived responsiveness with optimistic UI.

---

### ADR-004: In-Memory and Realtime Floor Queue Synchronization

- **Decision**: In `updateWorkOrderLaborTasksAction`:
  1. Validate `orderId` (supporting both UUID and order number).
  2. If Supabase is connected, update `work_orders.labor_tasks` and `updated_at`.
  3. Update `inMemoryOrders` so fallback environments and instant drawer re-opens reflect the new task state.
  4. Broadcast `WORK_ORDER_LABOR_TASKS_UPDATED` over the Supabase Realtime channel `operational-intelligence`.
  5. In `workshop-queue-client.tsx`, update the local `orders` state array immediately when tasks are updated.
- **Rationale**:
  - When the mechanic closes the drawer and clicks "Inspect" on the same order, `workshop-queue-client.tsx` re-reads from its `orders` state. Without local synchronization, reopening the drawer would show stale state until a full page reload.
  - Realtime broadcast allows other terminals or supervisors on the floor to see diagnostic progress live.
- **Consequences**:
  - Perfect consistency across drawer instances, local queue state, database, and peer terminals.

---

## 3. Design Token & UI Conformance

- All UI states (badges, buttons, text colors, borders) MUST use SWIFT Semantic Design Tokens:
  - Surface backgrounds: `bg-bg-surface`, `bg-bg-card`
  - Hover states: `hover:bg-bg-hover`
  - Neutral borders: `border-border`, `border-border-subtle`
  - Checklist item checked icon: `text-success` (`CheckSquare`)
  - Checklist item unchecked icon: `text-text-muted` (`Square`)
  - Strikethrough text when checked: `line-through text-text-muted`
  - Normal text when unchecked: `text-text-primary font-medium`
  - Save status indicator: `text-success` for saved, `text-text-muted` for saving
  - Save button: `bg-primary hover:bg-primary-hover text-white`
