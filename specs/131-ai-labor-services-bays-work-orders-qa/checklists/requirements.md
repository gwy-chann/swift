# Requirements Quality Checklist — SIAA-131

**Feature**: Read-Only Labor Services, Service Bays & Work Orders Q&A  
**Spec**: `specs/131-ai-labor-services-bays-work-orders-qa/spec.md`

## Completeness & Traceability
- [x] User story matches Jira `SIAA-131` (Cashier & Admin counter inquiries for labor services, service bays, and work orders).
- [x] All 4 Gherkin acceptance scenarios from Jira `SIAA-131` are explicitly mapped to tool behavior and test cases.
- [x] Dependencies `SIAA-128` and `SIAA-133` are verified present on `origin/main` before implementation.

## Data Grounding & Privacy Invariants
- [x] `lookup_labor_services` defaults to `active: true` for all users.
- [x] `includeInactive: true` is strictly restricted to `roleScope === "admin"` (ignored / forced `active: true` for `cashier`).
- [x] `get_service_bay_availability` computes exact aggregate counts (`AVAILABLE`, `OCCUPIED`, `QUEUED`, `totalBays`) and joins active linked work orders.
- [x] `lookup_work_orders` supports lookups by `orderNumber`, `plateNumber`, `customerName`, `status` (normalizing `IN_PROGRESS` / `IN PROGRESS`), `serviceCode`, `bayName`, and `query`.
- [x] Mechanic join projects ONLY `fullName` via Prisma `select: { fullName: true }` and strips all email/PIN/employeeId/role/auth fields.
- [x] Missing work orders or unknown services return deterministic `found: false` payloads with clear "not found in SWIFT" messages.

## Read-Only Enforcement & Resilience
- [x] Zero Prisma write calls (`create`, `update`, `upsert`, `delete`, `$executeRaw`, `$transaction`) across `lib/ai/` and `app/api/ai/`.
- [x] All tools register through `registerReadOnlyTool` with `accessMode: "read-only"` and `allowedRoles: ["admin", "cashier"]`.
- [x] Tool responses respect `AI_CHAT_LIMITS.MAX_TOOL_PAYLOAD_BYTES` via row limits and `capToolPayload` bounding.
- [x] No UI changes required; existing floating AI chat shell (`SIAA-128`) and design tokens remain intact and WCAG 2.1 AA compliant.
