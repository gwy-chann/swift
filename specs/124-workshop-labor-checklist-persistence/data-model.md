# Data Model & Persistence Architecture: SIAA-124

## 1. Work Order Entity Architecture with Persisted Labor Tasks

```
+-------------------------------------------------------------+
|                        WorkOrder                            |
+-------------------------------------------------------------+
| id: UUID (PK)                                               |
| order_number: TEXT (Unique, e.g. "WO-2026-2545")            |
| bay_id: UUID (FK -> service_bays.id, nullable)              |
| customer_name: TEXT                                         |
| customer_phone: TEXT                                        |
| vehicle_model: TEXT                                         |
| plate_number: TEXT                                          |
| service_code: TEXT                                          |
| service_name: TEXT                                          |
| mechanic_id: UUID (FK -> profiles.id, nullable)             |
| status: WorkOrderStatus                                     |
| estimated_duration_minutes: INTEGER                         |
| started_at: TIMESTAMPTZ (nullable)                          |
| completed_at: TIMESTAMPTZ (nullable)                        |
| notes: TEXT (nullable)                                      |
| labor_tasks: JSONB DEFAULT '[]'::jsonb NOT NULL             |  <-- SIAA-124 PERSISTENCE
| created_at: TIMESTAMPTZ                                     |
| updated_at: TIMESTAMPTZ                                     |
+-------------------------------------------------------------+
```

---

## 2. WorkOrderLaborTask Schema & Lifecycle

### TypeScript Interface:
```typescript
export interface WorkOrderLaborTask {
  id: string;              // Unique task ID within order (e.g. '1', '2', '3')
  description: string;     // Task title / inspection description
  completed: boolean;      // True if performed and checked off by mechanic
  notes?: string;          // Optional mechanic notes / diagnostic comments
  completedAt?: string;    // ISO timestamp when task was toggled complete
}
```

### JSONB Structure stored in `work_orders.labor_tasks`:
```json
[
  {
    "id": "1",
    "description": "Initial diagnostic & safety check",
    "completed": true,
    "completedAt": "2026-12-01T08:15:00.000Z"
  },
  {
    "id": "2",
    "description": "Execute scheduled repair service",
    "completed": false
  },
  {
    "id": "3",
    "description": "Post-service road test & inspection",
    "completed": false
  }
]
```

---

## 3. Checklist Invariants Across Work Order Status Transitions

| Work Order Status Transition | Allowed Task Toggling | Checklist Retention Behavior |
| :--- | :--- | :--- |
| `QUEUED` (Initial Creation) | View Only / Prep | Standard tasks initialized with `completed: false`. |
| `QUEUED` -> `IN PROGRESS` ("Start Job") | **Active Toggling** | **PRESERVED**: Does NOT reset or auto-check tasks. Existing task completion states are untouched. |
| `IN PROGRESS` -> `PENDING_PARTS` | **Active Toggling** | **PRESERVED**: Completed diagnostic items remain checked while waiting for parts. |
| `PENDING_PARTS` -> `IN PROGRESS` | **Active Toggling** | **PRESERVED**: Resuming work retains previous task states. |
| `IN PROGRESS` -> `COMPLETED` | View / Review | **PRESERVED**: Final completed status of all tasks is archived with the work order. |

---

## 4. Realtime Broadcast Event Payload

### Channel: `operational-intelligence`
### Event: `WORK_ORDER_LABOR_TASKS_UPDATED`

```typescript
export interface WorkOrderLaborTasksUpdatedBroadcastPayload {
  orderId: string;
  orderNumber: string;
  laborTasks: WorkOrderLaborTask[];
  updatedAt: string;
}
```

---

## 5. PostgreSQL Migration DDL

```sql
-- Migration: 20261201120000_add_labor_tasks_to_work_orders.sql
ALTER TABLE public.work_orders 
ADD COLUMN IF NOT EXISTS labor_tasks JSONB DEFAULT '[]'::jsonb NOT NULL;

COMMENT ON COLUMN public.work_orders.labor_tasks IS 'Persisted diagnostic and labor checklist items [{id, description, completed, notes, completedAt}]';
```
