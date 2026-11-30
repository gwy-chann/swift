# Data Model & State Machine: SIAA-123

## 1. Work Order Entity Architecture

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
| created_at: TIMESTAMPTZ                                     |
| updated_at: TIMESTAMPTZ                                     |
+-------------------------------------------------------------+
```

---

## 2. Work Order State Machine & Precondition Matrix

```mermaid
stateDiagram-v2
    [*] --> QUEUED : Intake / Checkout Created
    
    state "QUEUED (Unassigned)" as Q_Unassigned
    state "QUEUED (Assigned)" as Q_Assigned
    
    Q_Unassigned --> Q_Assigned : Mechanic Claims (claimWorkOrderAction)\nor Admin Dispatches (assignMechanicAction)
    
    Q_Unassigned --> [*] : CANCELLED
    Q_Unassigned --> IN_PROGRESS : BLOCKED (Requires Assigned Mechanic)
    
    Q_Assigned --> IN_PROGRESS : Mechanic Clicks "Start Job"\n(updateWorkshopOrderStatusAction)
    Q_Assigned --> CANCELLED : Admin / Customer Cancels
    
    IN_PROGRESS --> PENDING_PARTS : Parts Missing / Requested
    PENDING_PARTS --> IN_PROGRESS : Parts Delivered / Resumed
    IN_PROGRESS --> COMPLETED : All Labor & Inspection Finished
    IN_PROGRESS --> CANCELLED : Aborted by Supervisor
    
    COMPLETED --> [*] : Invoiced & Discharged
    CANCELLED --> [*] : Archived
```

### Transition & Precondition Table

| From Status | To Status | Allowed? | Preconditions & Invariants |
| :--- | :--- | :--- | :--- |
| `QUEUED` (unassigned) | `QUEUED` (assigned) | **YES** | Mechanic must be timed in (on shift); sets `mechanic_id`, status remains `QUEUED`. |
| `QUEUED` (unassigned) | `IN PROGRESS` | **NO (BLOCKED)** | **REJECTED**: `Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting`. |
| `QUEUED` (assigned) | `IN PROGRESS` | **YES** | `mechanic_id` is present; sets `started_at = now()`, transitions bay to `OCCUPIED`. |
| `QUEUED` | `CANCELLED` | **YES** | Allowed by admin or manager with cancellation note. |
| `IN PROGRESS` | `PENDING_PARTS` | **YES** | Pauses timer; flags missing parts. |
| `PENDING_PARTS` | `IN PROGRESS` | **YES** | Resumes active repair timer. |
| `PENDING_PARTS` | `COMPLETED` | **NO (BLOCKED)** | Must resume to `IN PROGRESS` before final completion. |
| `IN PROGRESS` | `COMPLETED` | **YES** | Records `completed_at = now()`; marks bay `AVAILABLE`. |
| `COMPLETED` | *any* | **NO** | Terminal immutable state. |
| `CANCELLED` | *any* | **NO** | Terminal immutable state. |

---

## 3. Realtime Broadcast Event Payloads

### `WORK_ORDER_ASSIGNED` (Channel: `operational-intelligence`)
```typescript
interface WorkOrderAssignedBroadcastPayload {
  id: string;              // Work order UUID
  order_number: string;    // Alphanumeric order number
  mechanic_id: string;     // Assigned technician UUID
  mechanic_name: string;   // Display name of technician
  status: 'QUEUED';        // Always remains QUEUED upon claim/assign
  updated_at: string;      // ISO 8601 timestamp
}
```

### `WORK_ORDER_UPDATED` (Channel: `operational-intelligence`)
```typescript
interface WorkOrderUpdatedBroadcastPayload {
  id: string;              // Work order UUID or order number
  status: WorkOrderStatus; // New status (e.g., 'IN PROGRESS', 'COMPLETED')
  updated_at: string;      // ISO 8601 timestamp
}
```

---

## 4. DTO & UI Contract Models

### `DetailedWorkOrder` (Staff Terminal Queue)
```typescript
interface DetailedWorkOrder {
  id: string;
  orderNumber: string;
  bayId: string | null;
  bayName: string;
  customerName: string;
  customerPhone: string;
  vehicleModel: string;
  plateNumber: string;
  serviceCode: string;
  serviceName: string;
  mechanicId: string | null;
  mechanicName?: string;
  status: WorkOrderStatus;
  estimatedDurationMinutes: number;
  remainingMinutes: number;
  startedAt: string | null;
  completedAt: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
```

### `AdminMotorRepairItem` (Admin Repairs Dashboard)
```typescript
interface AdminMotorRepairItem {
  id: string;
  orderNumber: string;
  bayId: string | null;
  bayName: string;
  customerName: string;
  customerPhone: string;
  vehicleModel: string;
  plateNumber: string;
  serviceCode: string;
  serviceName: string;
  mechanicId: string | null;
  mechanicName: string | null;
  status: 'QUEUED' | 'IN PROGRESS' | 'PENDING_PARTS' | 'COMPLETED' | 'CANCELLED';
  estimatedDurationMinutes: number;
  remainingMinutes: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```
