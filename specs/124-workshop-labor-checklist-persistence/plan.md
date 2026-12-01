# Implementation Plan: SIAA-124 Workshop Labor Checklist Persistence

## 1. Architecture Overview & Boundary Mapping

```mermaid
flowchart TD
    subgraph UI ["Client Layer (Floor Terminal & Drawer)"]
        WQC[workshop-queue-client.tsx] -->|passes order & onUpdateLaborTasks| WODD[work-order-detail-drawer.tsx]
        WODD -->|toggle task| OPT[Optimistic Local State & Debounced Auto-Save]
        WODD -->|onUpdateLaborTasks| WQC
    end

    subgraph ServerActions ["Server Actions Layer (Next.js)"]
        WQC -->|updateWorkOrderLaborTasksAction| ULA[lib/workshop/workshop-actions.ts]
        ULA -->|mapDbRowToDetailedWorkOrder| MAP[Row Mapper with Real Labor Tasks]
    end

    subgraph DataLayer ["Persistence & Sync"]
        ULA -->|UPDATE work_orders SET labor_tasks| PG[(Supabase PostgreSQL)]
        ULA -->|in-memory cache update| MEM[(inMemoryOrders Store)]
        ULA -->|broadcast WORK_ORDER_LABOR_TASKS_UPDATED| RT[Supabase Realtime Channel]
        RT -->|live update| WQC
    end
```

---

## 2. File Modification & Creation Inventory

| File Path | Action | Description |
| :--- | :--- | :--- |
| `supabase/migrations/20261201120000_add_labor_tasks_to_work_orders.sql` | **Create** | Add `labor_tasks JSONB DEFAULT '[]'::jsonb NOT NULL` to table `work_orders`. |
| `lib/workshop/workshop-actions.ts` | **Modify** | Add `labor_tasks` to `DbWorkOrderRow`, remove synthetic completion mask, implement `updateWorkOrderLaborTasksAction`, broadcast realtime events. |
| `components/staff/workshop/work-order-detail-drawer.tsx` | **Modify** | Sync local checklist state from `order.laborTasks`, implement optimistic toggle, saving/saved feedback badge, and persist via `onUpdateLaborTasks`. |
| `components/staff/workshop/workshop-queue-client.tsx` | **Modify** | Add `handleUpdateLaborTasks` to synchronize `orders` client state, invoke server action with rollback on error, and subscribe to realtime checklist updates. |
| `lib/workshop/__tests__/labor-tasks-persistence.test.ts` | **Create** | Unit & integration tests verifying labor tasks persistence, toggle invariants, and status transition retention. |

---

## 3. Detailed Component & Implementation Design

### A. Database Migration (`supabase/migrations/20261201120000_add_labor_tasks_to_work_orders.sql`)
- Adds `labor_tasks JSONB DEFAULT '[]'::jsonb NOT NULL` to `public.work_orders`.
- Comments the column for documentation.

### B. Workshop Actions (`lib/workshop/workshop-actions.ts`)
- Update `DbWorkOrderRow`:
  ```typescript
  labor_tasks?: WorkOrderLaborTask[] | null;
  ```
- Update `mapDbRowToDetailedWorkOrder`:
  - If `row.labor_tasks` exists and has items, use `row.labor_tasks`.
  - Otherwise, fallback to `mockMatch?.laborTasks` or standard default tasks.
  - Remove `completed: status !== 'QUEUED'` and `completed: status === 'COMPLETED'`.
- Implement `updateWorkOrderLaborTasksAction(orderId: string, tasks: WorkOrderLaborTask[])`:
  - Validate parameters with `validateLaborTasks(tasks)`.
  - Match order by UUID or orderNumber.
  - Update `inMemoryOrders`.
  - Update Supabase `work_orders` column `labor_tasks` and `updated_at`.
  - Broadcast `WORK_ORDER_LABOR_TASKS_UPDATED` event on channel `operational-intelligence`.
  - Revalidate paths.
- Ensure status transitions (`updateWorkshopOrderStatusAction`) do not wipe `laborTasks`.

### C. Drawer UI (`components/staff/workshop/work-order-detail-drawer.tsx`)
- Introduce `onUpdateLaborTasks?: (tasks: WorkOrderLaborTask[]) => Promise<void> | void` prop.
- Maintain `tasks: WorkOrderLaborTask[]` state initialized from `order.laborTasks`.
- When `order.id` or `order.laborTasks` changes, rehydrate local state.
- Add save state status: `'idle' | 'saving' | 'saved' | 'error'`.
- On clicking a task toggle:
  - Optimistically flip `task.completed`.
  - Set status to `'saving'`.
  - Trigger auto-save via `onUpdateLaborTasks(updatedTasks)`.
  - Upon resolution, display "Saved" with checkmark for 2 seconds.
- Provide a subtle status indicator right next to the "Diagnostic & Labor Checklist" header.
- Add an explicit "Save Checklist" action button when dirty changes are uncommitted.

### D. Floor Queue Client (`components/staff/workshop/workshop-queue-client.tsx`)
- Implement `handleUpdateLaborTasks`:
  - Update the matching order in `orders` state array immediately.
  - Call `updateWorkOrderLaborTasksAction(order.id, updatedTasks)`.
  - If server action fails, roll back local order state and show error toast.
- In `useEffect` subscribing to realtime channel, handle `WORK_ORDER_LABOR_TASKS_UPDATED` by updating `orders` state for matching `orderId`.

---

## 4. Atomic Commit Staging Strategy

Following `.agents/rules/atomic-commit.md`:
1. **Unit 1**: `docs(specs): [SIAA-124] establish SpecKit specification, research, data model, contracts, and tasks for labor checklist persistence`
2. **Unit 2**: `feat(db): [SIAA-124] add labor_tasks JSONB column to work_orders table`
3. **Unit 3**: `feat(workshop): [SIAA-124] implement labor tasks persistence server action, row mapper, and verification tests`
4. **Unit 4**: `feat(workshop): [SIAA-124] wire optimistic checklist toggle, save indicator, and floor queue client synchronization`
5. **Unit 5**: `docs(specs): [SIAA-124] mark tasks complete and record verification results`
