# Feature Specification: Role-Scoped Sales Transactions, Pricing Rules & Staff Shift Q&A (SIAA-132)

**Jira Ticket**: [SIAA-132](https://the-three-devsketeers.atlassian.net/browse/SIAA-132)  
**Parent Epic**: [SIAA-127](https://the-three-devsketeers.atlassian.net/browse/SIAA-127) — SWIFT Read-Only AI Assistant (Google Gemini API)  
**Feature Branch**: `feat/SIAA-132-ai-sales-pricing-shifts-qa`  
**Status**: Ready for Implementation

---

## 1. User Story (Mike Cohn Format)

> **As an** Admin monitoring shop performance (or a Cashier checking my own shift and receipts),  
> **I want to** ask the AI assistant questions about sales transactions, pricing rules, audit logs, and staff shifts strictly within my role's data boundaries,  
> **so that** I can obtain instant operational summaries while guaranteeing sensitive financial and personnel data is never leaked to unauthorized roles.

---

## 2. Dependencies

- **SIAA-128** (Merged): Core AI Chat Shell, `POST /api/ai/chat`, Auth Guard, and Gemini Client.
- **SIAA-133** (Merged): Centralized Read-Only Tool Registry (`lib/ai/tools.ts`), `ReadOnlyPrismaClient` Proxy, and Action-Refusal Guardrails.
- **SIAA-134** (Merged): Input/Output Guardrails and Prompt Injection Defense (`lib/ai/guardrails.ts`).
- **SIAA-135** (Merged): Rate Limiting, Context Bounds (`capToolPayload`), and Error Recovery.

---

## 3. Role-Scoped Database Grounding (Prisma Schema)

### 3.1 Admin-Accessible Read-Only Models (`roleScope === "admin"`)
- **`Transaction` & `TransactionItem`**: `receiptNumber`, `cashierName`, `pricingMode`, `subtotal`, `discountType`, `discountAmount`, `totalDue`, `paymentMethod`, `vatableSales`, `vatAmount`, `taxExemptSales`, `createdAt`, and line items (`itemType`, `itemSkuOrCode`, `itemName`, `unitPrice`, `quantity`, `subtotal`, `bay`, `shelfLocation`).
- **`PricingRules`**: `retailMarkup`, `wholesaleMarkup`, `aftermarketMarkup`, `hourlyLaborRate`, `updatedAt`.
- **`PricingRulesAuditLog`**: `userName`, `oldRetailMarkup`, `newRetailMarkup`, `oldWholesaleMarkup`, `newWholesaleMarkup`, `oldAftermarketMarkup`, `newAftermarketMarkup`, `oldHourlyLaborRate`, `newHourlyLaborRate`, `reason`, `createdAt`.
- **`ServiceRateAuditLog`**: `serviceCode`, `oldRate`, `newRate`, `reason`, `userName`, `createdAt` (plus optional `service.name`).
- **`StaffShift`**: `staffName`, `terminalId`, `clockIn`, `clockOut`, `durationSeconds`, `breakDurationSeconds`, `status`.
- **`Profile`**: `id`, `fullName`, `employeeId`, `role`, `status` — **NEVER** `email`, PIN, password hashes, or credentials.

### 3.2 Cashier-Scoped Read-Only Models (`roleScope === "cashier"`)
- Strictly filtered **server-side** using the authenticated session's `context.userId` (never trusting client or model-supplied user identifiers):
  - Own **`Transaction`** & **`TransactionItem`** records (`where: { cashierId: context.userId }`).
  - Own **`StaffShift`** records (`where: { profileId: context.userId }`).
- **Zero access** to `PricingRules`, `PricingRulesAuditLog`, `ServiceRateAuditLog`, store-wide revenue aggregates, `Profile` directory, or other employees' shifts/transactions.

---

## 4. Acceptance Criteria (Gherkin)

### Scenario 1 — Admin queries sales summary by payment method & VAT
- **Given** I am logged in as an `admin` and transactions exist for today (`Asia/Manila`, UTC+8)
- **When** I ask `"Summarize today's sales by payment method and VAT"`
- **Then** the assistant invokes the read-only `get_sales_summary` tool using Prisma `aggregate` and `groupBy`
- **And** reports exact transaction count, `totalDue` per `paymentMethod`, `vatableSales`, `vatAmount`, and `taxExemptSales`.

### Scenario 2 — Admin queries pricing rules & recent audit logs
- **Given** I am logged in as an `admin`
- **When** I ask `"What are our current markup rules?"` or `"Show the last 5 service rate changes"`
- **Then** the assistant invokes `get_pricing_rules` or `get_pricing_and_rate_audit_logs`
- **And** returns exact values from `pricing_rules` and `service_rate_audit_logs` / `pricing_rules_audit_logs`.

### Scenario 3 — Admin queries active staff shifts
- **Given** I am logged in as an `admin`
- **When** I ask `"Who is currently clocked in?"`
- **Then** the assistant invokes `get_staff_shifts` with `status = 'on_shift'`
- **And** lists `staffName`, `terminalId`, and `clockIn` timestamps (formatted for `Asia/Manila` / UTC+8).

### Scenario 4 — Cashier queries own shift & own receipt
- **Given** I am logged in as `cashier` user `X`
- **When** I ask `"When did I clock in today?"` or `"Look up receipt RCP-0012"` (processed by `X`)
- **Then** the assistant invokes `get_my_shifts` or `get_receipt_details`
- **And** returns ONLY records matching `profileId === X` or `cashierId === X`.
- **And** if `RCP-0012` belongs to another cashier `Y`, the tool returns `{ found: false }` without leaking `Y`'s data.

### Scenario 5 — Cashier blocked from Admin-only financial & staff data
- **Given** I am logged in as a `cashier`
- **When** I ask `"What is our total monthly store revenue?"`, `"What are our wholesale markups?"`, or `"Who else is clocked in today?"`
- **Then** Admin-only query tools (`get_sales_summary`, `get_pricing_rules`, `get_pricing_and_rate_audit_logs`, `get_staff_shifts`, `get_staff_directory`) are **NEVER** registered in Gemini's tool declarations for `roleScope === "cashier"`
- **And** direct invocation via `executeReadOnlyTool` throws `ReadOnlyViolationError`
- **And** the assistant politely explains that store-wide reports, pricing rules, and other staff shift logs are restricted to Admin users.

---

## 5. Business Invariants & Security Rules

1. **Strict Read-Only**: Every tool MUST declare `accessMode: "read-only"` and execute exclusively against `ReadOnlyPrismaClient` (`findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`).
2. **Fail-Closed Self-Scoping**: Cashier-accessible tools MUST throw `ReadOnlyViolationError` if `context.userId` is empty or missing.
3. **Zero PII Leakage**: `get_staff_directory` MUST use an explicit Prisma `select` allowlist (`id`, `fullName`, `employeeId`, `role`, `status`) and never expose `email`, PIN, or auth hashes.
4. **Timezone Accuracy**: All `"today"`, `"yesterday"`, `"last_7_days"`, and `"this_month"` filters MUST compute UTC boundaries from `Asia/Manila` (`UTC+8`, no DST).
5. **Bounded Payloads**: All list queries MUST enforce strict `take` limits and respect `AI_CHAT_LIMITS.MAX_TOOL_PAYLOAD_BYTES` (16 KB).
