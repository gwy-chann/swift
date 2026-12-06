# Feature Specification: Read-Only Labor Services, Service Bays & Work Orders Q&A

**Feature Branch**: `feat/SIAA-131-ai-labor-services-bays-work-orders-qa`  
**Jira Issue**: `SIAA-131` (Parent Epic: `SIAA-127` — SWIFT Read-Only AI Assistant)  
**Dependencies**: `SIAA-128` (Core AI Chat Shell & API Route), `SIAA-133` (Read-Only Tool Registry & Action-Refusal Guardrails)  
**Status**: In Progress

---

## 1. User Story (Mike Cohn Format)

**As a** Cashier or Admin handling customer service inquiries at the counter,  
**I want to** ask the AI assistant about active labor services, rates, durations, service bay availability, and work order statuses,  
**So that** I can provide customers with accurate service pricing, bay availability, and repair progress immediately.

---

## 2. Database Grounding & Read-Only Scope (Prisma Schema)

All tools execute exclusively through `ReadOnlyPrismaClient` (SIAA-133 Proxy) with zero write methods:

1. **`LaborService` (`labor_services`)**:
   - Read-only lookup of `code`, `name`, `bay`, `rate`, `duration`, `description`, `active`.
   - Defaults to `active === true`.
   - Only an authenticated `admin` (`roleScope === "admin"`) may explicitly request inactive/archived services (`includeInactive: true`). For `cashier` (`roleScope === "cashier"`), `active: true` is always enforced regardless of tool arguments.
2. **`ServiceBay` (`service_bays`)**:
   - Read-only lookup of `name`, `bayType`, `status` (e.g., `AVAILABLE`, `OCCUPIED`, `QUEUED`), `displayOrder`, and currently linked active `WorkOrder` count and safe summary details.
   - Always returns aggregate bay status counts (`totalBays`, `availableCount`, `occupiedCount`, `queuedCount`, `statusCounts`) so the assistant can report both matching bays and overall bay occupancy accurately.
3. **`WorkOrder` (`work_orders`)**:
   - Read-only lookup by `orderNumber`, `plateNumber`, `customerName`, `status` (normalizing `IN_PROGRESS` / `IN PROGRESS`, `QUEUED`, `COMPLETED`, etc.), `serviceCode`, `serviceName`, `vehicleModel`, or general `query`.
   - Joins ONLY safe relational display fields:
     - `bay`: `{ name, bayType, status }`
     - `mechanic`: `{ fullName }` — **NEVER** exposing `email`, `employeeId`, `permissions`, `role`, `status`, or PIN/auth fields.

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1 — Active Labor Service Rate & Duration Lookup
- **Given** `labor_services` contains active service `"SVC-TUNE"` (`"Full Tune-Up"`, rate `450.00`, duration `"45 mins"`, bay `"Bay 1"`) and an archived inactive service (`active: false`),
- **When** a Cashier or Admin asks `"How much is a tune-up and how long does it take?"`,
- **Then** the `lookup_labor_services` tool queries only `active: true` by default and returns only the active service with exact `code`, `name`, `rate`, `duration`, and `bay`.
- **And** if an Admin explicitly requests inactive/archived services (`includeInactive: true`), inactive services may be included; if a Cashier passes `includeInactive: true`, the tool still enforces `active: true`.

### Scenario 2 — Real-Time Service Bay Availability
- **Given** `service_bays` has 2 `AVAILABLE` bays and 1 `OCCUPIED` bay,
- **When** a Cashier or Admin asks `"Which service bays are free right now?"`,
- **Then** the `get_service_bay_availability` tool returns the exact names and bay types of the 2 `AVAILABLE` bays, notes that 1 bay is currently `OCCUPIED`, and includes active work order count/details for each bay.

### Scenario 3 — Work Order Lookup by Order Number or Plate Number
- **Given** `work_orders` has `"WO-2026-004"` for plate `"ABC-1234"` in status `IN_PROGRESS` assigned to mechanic `"Juan Dela Cruz"` in `"Bay 2"`,
- **When** a Cashier or Admin asks `"What is the status of WO-2026-004?"` or `"Check plate ABC-1234"`,
- **Then** the `lookup_work_orders` tool returns the exact `orderNumber`, `plateNumber`, `status`, `serviceName`, `bayName`, `mechanicName` (`"Juan Dela Cruz"`), and `estimatedDurationMinutes`, without projecting or returning any mechanic email, PIN, employee ID, or auth fields.

### Scenario 4 — No Active Work Orders or Unknown Service/Work Order
- **Given** no work order matches `"WO-9999"`,
- **When** a Cashier or Admin asks about `"WO-9999"`,
- **Then** `lookup_work_orders` returns `found: false` with a clear message stating that work order `"WO-9999"` was not found in SWIFT, and the assistant relays that clearly without fabricating data.

---

## 4. Functional Requirements

- **FR-001**: Register three read-only Gemini tools in `lib/ai/tools.ts` via `registerReadOnlyTool`: `lookup_labor_services`, `get_service_bay_availability`, and `lookup_work_orders`, all with `accessMode: "read-only"` and `allowedRoles: ["admin", "cashier"]`.
- **FR-002**: Ensure `lookup_labor_services` defaults to `active: true` and restricts `includeInactive: true` strictly to `roleScope === "admin"`.
- **FR-003**: Ensure `get_service_bay_availability` returns bays ordered by `displayOrder ASC`, aggregate counts across all bays by status, and linked active work orders (excluding completed/cancelled work orders) with safe mechanic `fullName` projection.
- **FR-004**: Ensure `lookup_work_orders` supports case-insensitive lookups by `orderNumber`, `plateNumber`, `customerName`, `status` (handling both `IN_PROGRESS` and `IN PROGRESS` formats), `serviceCode`, `serviceName`, `vehicleModel`, or general `query`, and projects ONLY `mechanic: { select: { fullName: true } }`.
- **FR-005**: Ensure tool results remain bounded (`take` limits and `capToolPayload` safeguard) to stay within `AI_CHAT_LIMITS.MAX_TOOL_PAYLOAD_BYTES`.
- **FR-006**: Wire workshop tools automatically into `lib/ai/gemini-client.ts` and reinforce tool-grounding and "not found in SWIFT" honesty in `buildSwiftSystemInstruction`.
- **FR-007**: Maintain 100% compatibility with SIAA-133 zero-write static code audit (`read-only-guardrails.test.ts`).

---

## 5. Non-Functional & Security Invariants

- Zero Prisma write methods (`create`, `update`, `upsert`, `delete`, `$executeRaw`, `$transaction`) anywhere in `lib/ai/`.
- Mechanic `Profile` queries MUST use explicit Prisma `select: { fullName: true }` and DTO output MUST strip any unexpected fields.
- All currency values returned as numeric PHP amounts (Decimal safely converted via `Number(...)`) for exact `₱` presentation.
