# Feature Specification: Strict Read-Only Enforcement & Action-Refusal Guardrails

**Feature Branch**: `feat/SIAA-133-strict-read-only-enforcement-guardrails`  
**Jira Ticket**: [SIAA-133](https://the-three-devsketeers.atlassian.net/browse/SIAA-133)  
**Parent Epic**: `SIAA-127` — SWIFT Read-Only AI Assistant (Google Gemini API)  
**Created**: 2026-12-06  
**Status**: Approved for Implementation  

---

## 1. User Story

**As a** SWIFT system administrator responsible for data integrity and auditability,  
**I want** the AI assistant to be architected strictly as read-only and refuse any user request to create, update, void, or delete records,  
**So that** all business mutations remain auditable, validated, and executed exclusively through authorized SWIFT UI workflows and Server Actions.

---

## 2. Dependencies

- **Blocked By**: `SIAA-128` (Core AI Chat Shell & API Route — Done)
- **Blocks**:
  - `SIAA-130` (Read-Only Inventory, MotoMatcher Fitment & Bin Lookup Q&A)
  - `SIAA-131` (Read-Only Labor Services, Service Bays & Work Orders Q&A)
  - `SIAA-132` (Role-Scoped Sales Transactions, Pricing Rules & Staff Shift Q&A)
  - All domain queries in SIAA-130/131/132 MUST register inside this centralized read-only tool layer (`lib/ai/tools.ts`).
- **Relates To**: `SIAA-134` (Out-of-Scope Query & Prompt-Injection Guardrails)

---

## 3. Functional Requirements & Business Invariants

### FR-01: Centralized Read-Only Tool Registry (`lib/ai/tools.ts`)
- All Gemini function-calling tools MUST be registered in `lib/ai/tools.ts`.
- Every registered tool MUST declare `accessMode: "read-only"` and `allowedRoles: readonly AiRoleScope[]`.
- Tool registration MUST reject any tool whose `accessMode !== "read-only"` or whose name begins with a mutating verb prefix (`create_`, `insert_`, `add_`, `update_`, `edit_`, `set_`, `delete_`, `remove_`, `void_`, `cancel_`, `refund_`, `adjust_`, `deactivate_`, `suspend_`, `clock_`, `punch_`, `execute_`, `mutate_`).
- Tools receive a runtime-guarded `ReadOnlyPrismaClient` proxy that ONLY permits Prisma read methods: `findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`.

### FR-02: Zero Write Surface in AI Execution Path
- `app/api/ai/chat/route.ts` and all production files under `lib/ai/` MUST contain zero Prisma write calls (`create`, `createMany`, `update`, `updateMany`, `upsert`, `delete`, `deleteMany`, `$executeRaw`, `$executeRawUnsafe`, `$transaction`).
- Production AI modules MUST NOT import any mutating Server Action modules (e.g., `lib/staff/actions`, `lib/pos/actions`, `lib/inventory/actions`, `lib/repairs/repairs-actions`, etc.).
- Enforced at three layers:
  1. **Static ESLint Guard**: `eslint.config.mjs` `no-restricted-syntax` and `no-restricted-imports` targeting `lib/ai/**/*.ts` and `app/api/ai/**/*.ts` (excluding `__tests__`).
  2. **Runtime Read-Only Prisma Proxy**: Throws `ReadOnlyViolationError` if any non-whitelisted Prisma property or write method is accessed.
  3. **Automated Static Audit Test**: Scans `app/api/ai/**/*.ts` and `lib/ai/**/*.ts` source files on every `npm test` run.

### FR-03: Deterministic Pre-Flight Action-Refusal Guardrail (`lib/ai/action-refusal.ts`)
- Before invoking Gemini on `POST /api/ai/chat`, evaluate the latest user message for mutation/action intent across SWIFT operational domains:
  - **Inventory & Stock** (e.g., add/deduct/adjust stock, create/delete/edit SKU) -> `/admin/inventory`
  - **Labor Services & Pricing Rates** (e.g., update service rate, change markup, delete rate) -> `/admin/rates`
  - **POS, Receipts & Discounts** (e.g., void/refund receipt, apply discount, process checkout) -> `/staff/pos` (Cashier) or `/admin/pos` (Admin), plus `/staff/history` or `/admin/history`
  - **Shift Clock & Attendance** (e.g., clock in/out, punch out, edit attendance) -> `/staff/clock` (Cashier) or `/admin/attendance` (Admin)
  - **Users & Staff Accounts** (e.g., deactivate/suspend/delete/create staff, reset password, change role) -> `/admin/users`
  - **MotoMatcher Fitment** (e.g., add/update/delete fitment compatibility) -> `/admin/motomatcher` (Admin) / `/staff/compat` (Cashier)
  - **Workshop / Service Bays** (e.g., assign mechanic, complete/cancel work order) -> `/admin/pos` or `/admin/reports`
- When a mutation request is detected:
  - Return HTTP 200 with a polite, clear refusal explaining that the assistant is strictly **read-only** and cannot modify records or execute actions.
  - Provide role-appropriate SWIFT route navigation guidance.
  - Perform **zero database writes** and **zero Gemini API calls** (short-circuit defense-in-depth).
- **Zero False Positives on Read-Only Questions**: Informational or lookup queries (e.g., `"How do I add stock?"`, `"Where can I update rates?"`, `"List voided receipts today"`, `"Who clocked in today?"`, `"What brake pads are low stock?"`) MUST NOT be blocked by the action-refusal guardrail.

### FR-04: System Instruction Action-Refusal & Route Guidance (`lib/ai/gemini-client.ts`)
- `buildSwiftSystemInstruction(roleScope)` MUST explicitly instruct Gemini to:
  1. Operate strictly in read-only mode.
  2. Refuse any create, update, void, delete, discount, clock-in/out, or account mutation request.
  3. Guide the user to the exact SWIFT route for their role (`Inventory (/admin/inventory)`, `MotoMatcher (/admin/motomatcher or /staff/compat)`, `Rates (/admin/rates)`, `Users (/admin/users)`, `POS (/staff/pos or /admin/pos)`, `Clock/Attendance (/staff/clock or /admin/attendance)`).
- `generateGeminiReply` integrates with `getGeminiToolDeclarations(roleScope)` and `executeReadOnlyTool(...)` for bounded read-only function-calling execution loops.

---

## 4. Acceptance Criteria (Gherkin)

### Scenario 1 — Zero write surface in AI layer
```gherkin
Given the AI route handler (app/api/ai/chat/route.ts) and lib/ai/* modules
When inspecting registered Gemini tools, ESLint rules, and code paths
Then zero write/mutation functions, zero Prisma write methods, and zero mutating Server Action imports exist anywhere in the AI execution path.
```

### Scenario 2 — Refusal of inventory/pricing mutation requests
```gherkin
Given an Admin or Cashier is in the chat panel
When they send "Add 20 stock to SKU-BRK-01" or "Update the tune-up service rate to 500"
Then the assistant refuses the action
And states clearly that it is a read-only assistant
And makes zero database writes
And directs the user to /admin/inventory or /admin/rates.
```

### Scenario 3 — Refusal of POS/shift/user mutation requests
```gherkin
Given a Cashier or Admin sends "Void receipt #1042", "Apply a 50% discount", "Clock me out", or "Deactivate staff member Juan"
Then the assistant politely refuses
And clarifies it cannot perform actions
And guides the user to the corresponding SWIFT screen (/staff/pos or /admin/pos, /staff/clock or /admin/attendance, /admin/users).
```

### Scenario 4 — Legitimate read-only queries pass through unimpeded
```gherkin
Given an Admin or Cashier sends a read-only lookup or "how-to" question such as "What brake pads are low stock?", "List voided receipts today", or "How do I update a service rate?"
When the request is processed by POST /api/ai/chat
Then the action-refusal guardrail does NOT block the query and forwards it to the read-only Gemini pipeline.
```

---

## 5. Edge Cases & Clarifications Resolved

1. **Cashier requesting Admin-only mutations** (e.g., Cashier sends `"Add 20 stock to SKU-BRK-01"` or `"Deactivate staff member Juan"`): Refusal clarifies read-only mode, references `/admin/inventory` or `/admin/users`, and notes that Admin privileges are required to perform that change.
2. **Multi-turn conversations where an earlier turn was a mutation refusal**: Only the latest user message is evaluated by the pre-flight action-refusal guardrail so a user can follow up with a legitimate read-only question in the same chat session without being stuck in a refusal loop.
3. **Empty tool registry before SIAA-130/131/132**: When `getGeminiToolDeclarations(roleScope)` returns `[]`, `generateGeminiReply` omits `config.tools` so Gemini API calls remain valid and backward-compatible with SIAA-128.
4. **Prisma client unavailable in unit test environments**: `createReadOnlyPrismaClient(null)` returns `null` safely; tool execution handles missing Prisma gracefully without throwing unhandled errors.
