# Research & Architecture Decisions — SIAA-131

## 1. Existing AI Assistant Infrastructure (SIAA-128, SIAA-133, SIAA-134, SIAA-135)

- **Tool Registry (`lib/ai/tools.ts`)**:
  - Provides `registerReadOnlyTool`, `getRegisteredReadOnlyTools`, `getGeminiToolDeclarations`, `executeReadOnlyTool`, and `createReadOnlyPrismaClient`.
  - Injects a strict `ReadOnlyPrismaClient` Proxy that whitelists only `findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, and `groupBy`.
  - Enforces `accessMode === "read-only"`, rejects mutating tool-name prefixes, and checks `tool.allowedRoles.includes(roleScope)`.
- **Gemini Function-Calling Loop (`lib/ai/gemini-client.ts`)**:
  - Already fetches `getGeminiToolDeclarations(params.roleScope)` and executes a bounded multi-round (`MAX_TOOL_CALL_ROUNDS = 4`) tool-calling loop using `executeReadOnlyTool`.
  - Uses `@google/genai` `Type` enum for `FunctionDeclaration` schemas.
- **Context Bounds (`lib/ai/context-bounds.ts`)**:
  - Provides `capToolPayload(payload, AI_CHAT_LIMITS.MAX_TOOL_PAYLOAD_BYTES)` (16 KiB limit) to protect free-tier token budgets.
- **Static Write Audit (`lib/ai/__tests__/read-only-guardrails.test.ts`)**:
  - Scans every `.ts` file under `lib/ai` and `app/api/ai` (excluding `__tests__`) to guarantee zero Prisma/Supabase write calls and zero Server Action imports.
  - Also calls `resetReadOnlyToolRegistryForTests()` in `afterEach()` and asserts exact tool count when registering a mock tool in isolation. Therefore, `generateGeminiReply` should ensure built-in tools are registered on demand, and `workshop-tools.ts` should register idempotently via `registerWorkshopReadOnlyTools()`.

## 2. Prisma Schema Findings (`prisma/schema.prisma` & `supabase/seed.sql`)

- **`LaborService` (`labor_services`)**:
  - Fields: `id`, `code` (unique), `name`, `bay`, `rate` (`Decimal(10, 2)`), `duration`, `description?`, `active` (`Boolean`, default `true`), `createdAt`, `updatedAt`.
  - Seeded codes: `SRV-OIL-01`, `SRV-CVT-01`, `SRV-TIRE-01`, `SRV-BRK-01`, `SRV-TUNE-01`, `SRV-FORK-01`.
- **`ServiceBay` (`service_bays`)**:
  - Fields: `id`, `name` (unique), `bayType`, `status` (default `"AVAILABLE"`), `displayOrder` (default `0`), `workOrders` relation.
  - Seeded bays: `Bay 1 (Quick Bay)` (`OCCUPIED`), `Bay 2 (Scooter Bay)` (`OCCUPIED`), `Bay 3 (Mechanical Bay)` (`QUEUED`), `Bay 4 (Heavy Repair)` (`AVAILABLE`).
- **`WorkOrder` (`work_orders`)**:
  - Fields: `id`, `orderNumber` (unique), `bayId?`, `customerName`, `vehicleModel`, `plateNumber`, `serviceCode`, `serviceName`, `mechanicId?`, `status` (default `"QUEUED"`), `estimatedDurationMinutes` (default `30`), `startedAt?`, `completedAt?`, `notes?`, `bay` relation (`ServiceBay?`), `mechanic` relation (`Profile?`).
  - **Important schema discrepancy discovered in `supabase/seed.sql`**:
    - Seeded work orders use `'IN PROGRESS'` (with a space), whereas Jira / API conventions may pass `'IN_PROGRESS'` (with an underscore).
    - **Decision**: Normalize status filters in `lookup_work_orders` so filtering for `"IN_PROGRESS"` or `"IN PROGRESS"` matches both `"IN_PROGRESS"` and `"IN PROGRESS"` (case-insensitive), and classify active work orders as any status not in `["COMPLETED", "CANCELLED", "CANCELED"]`.

## 3. Security & Privacy Decisions

- `Profile` contains sensitive fields (`email`, `employeeId`, `permissions`, `role`, `status`, and DB-level `pin_hash`).
- **Decision**: Every `WorkOrder` Prisma query MUST explicitly specify `mechanic: { select: { fullName: true } }` AND the output mapper MUST construct a plain DTO exposing ONLY `mechanicName: row.mechanic?.fullName ?? null` — never forwarding the raw `mechanic` object.
- **Decision**: `lookup_labor_services` checks `const includeInactive = context.roleScope === "admin" && args.includeInactive === true;` so Cashiers can never view archived/inactive services even via crafted arguments.
