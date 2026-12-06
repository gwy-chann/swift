# Data Model & Read-Only DTOs — SIAA-131

## 1. Source Prisma Models (Read-Only)

| Model | Table | Projected Fields | Excluded / Forbidden Fields |
| --- | --- | --- | --- |
| `LaborService` | `labor_services` | `code`, `name`, `bay`, `rate`, `duration`, `description`, `active` | `rateAuditLogs` (audit history not required for counter Q&A) |
| `ServiceBay` | `service_bays` | `name`, `bayType`, `status`, `displayOrder`, active `workOrders` | Internal UUIDs omitted from LLM payload |
| `WorkOrder` | `work_orders` | `orderNumber`, `plateNumber`, `customerName`, `status`, `serviceCode`, `serviceName`, `vehicleModel`, `estimatedDurationMinutes`, `startedAt`, `completedAt`, `bay.name`, `bay.bayType`, `mechanic.fullName` | `mechanic.email`, `mechanic.employeeId`, `mechanic.permissions`, `mechanic.role`, `mechanic.status`, `pin_hash`, internal UUIDs |

## 2. Tool DTOs

### `LaborServiceDto`
```ts
export interface LaborServiceDto {
  code: string;
  name: string;
  bay: string;
  rate: number;
  duration: string;
  description: string | null;
  active: boolean;
}
```

### `ServiceBayActiveWorkOrderDto`
```ts
export interface ServiceBayActiveWorkOrderDto {
  orderNumber: string;
  plateNumber: string;
  customerName: string;
  vehicleModel: string;
  serviceCode: string;
  serviceName: string;
  status: string;
  estimatedDurationMinutes: number;
  startedAt: string | null;
  mechanicName: string | null;
}
```

### `ServiceBayDto`
```ts
export interface ServiceBayDto {
  name: string;
  bayType: string;
  status: string;
  displayOrder: number;
  activeWorkOrderCount: number;
  activeWorkOrders: ServiceBayActiveWorkOrderDto[];
}
```

### `WorkOrderDto`
```ts
export interface WorkOrderDto {
  orderNumber: string;
  plateNumber: string;
  customerName: string;
  vehicleModel: string;
  serviceCode: string;
  serviceName: string;
  status: string;
  estimatedDurationMinutes: number;
  startedAt: string | null;
  completedAt: string | null;
  bayName: string | null;
  bayType: string | null;
  mechanicName: string | null;
}
```

## 3. Status Normalization Rules

- Work order status equivalence:
  - `"IN_PROGRESS"` <-> `"IN PROGRESS"` (case-insensitive)
  - `"QUEUED"` -> `"QUEUED"`
  - `"COMPLETED"` -> `"COMPLETED"`
  - `"CANCELLED"` <-> `"CANCELED"`
- Active work order definition: `status` normalized upper-case is NOT in `{"COMPLETED", "CANCELLED", "CANCELED"}`.
- Service bay status summary counts:
  - `availableCount`: bays with normalized status `"AVAILABLE"`
  - `occupiedCount`: bays with normalized status `"OCCUPIED"`
  - `queuedCount`: bays with normalized status `"QUEUED"`
  - `otherCount`: any other bay status
  - `statusCounts`: full frequency map keyed by upper-case status
