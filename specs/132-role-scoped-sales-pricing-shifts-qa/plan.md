# Technical Implementation Plan: SIAA-132

## 1. Architecture Overview

```mermaid
flowchart LR
    U[POST /api/ai/chat] --> A[Auth & RBAC Guard\nauth-guard.ts]
    A --> G1[Input Guardrails\nguardrails.ts\nCashier Admin-Only Pre-Filter]
    G1 --> G2[Action Refusal\naction-refusal.ts]
    G2 --> GEM[Gemini Client\ngemini-client.ts]
    GEM -->|roleScope = admin| ADM[Admin + Self Tools\n7 Read-Only Tools]
    GEM -->|roleScope = cashier| CSH[Cashier Self-Scoped Only\nget_receipt_details, get_my_shifts]
    ADM --> PRX[ReadOnlyPrismaClient Proxy]
    CSH -->|WHERE userId = session| PRX
    PRX --> TZ[Manila Time Helper\nmanila-time.ts UTC+8]
```

## 2. File-by-File Plan

| File | Action | Purpose |
| --- | --- | --- |
| `lib/ai/manila-time.ts` | **Create** | Deterministic `Asia/Manila` (`UTC+8`, no DST) date range resolver (`today`, `yesterday`, `last_7_days`, `this_month`, `custom`) and Manila timestamp formatter. |
| `lib/ai/tools/sales-pricing-shifts.ts` | **Create** | Implements and registers the 7 read-only Gemini tools: 5 Admin-only (`get_sales_summary`, `get_pricing_rules`, `get_pricing_and_rate_audit_logs`, `get_staff_shifts`, `get_staff_directory`) and 2 self-scoped (`get_receipt_details`, `get_my_shifts`), with strict server-side `userId` filtering, PII allowlisting, and Decimal normalization. |
| `lib/ai/gemini-client.ts` | **Update** | Invoke idempotent `registerSalesPricingShiftTools()` before `getGeminiToolDeclarations(params.roleScope)`; refine Cashier system prompt boundary to clarify self-scoped receipts/shifts vs Admin-only store reports, markups, and other staff shifts. |
| `lib/ai/guardrails.ts` | **Update** | Expand `ADMIN_ONLY_DATA_PHRASES` for Cashier pre-filter to block wholesale/retail/aftermarket markup rules, store revenue, service rate audit logs, and other employees' shifts (`who else is clocked in`) without false-positiving on Cashier self-shift or own-receipt queries. |
| `lib/ai/__tests__/sales-pricing-shifts-tools.test.ts` | **Create** | Comprehensive TDD test suite covering Manila UTC+8 timezone boundaries, all 5 Gherkin scenarios, Admin-only tool exclusion from `getGeminiToolDeclarations("cashier")`, fail-closed `ReadOnlyViolationError`, PII exclusion on `Profile`, and Cashier guardrail blocking. |

## 3. Verification Plan

1. `npx tsc --noEmit` — Zero TypeScript errors.
2. `npm run lint` — Zero ESLint / SonarJS / SIAA-133 read-only rule errors.
3. `npm test` — All existing AI & domain tests + new `sales-pricing-shifts-tools.test.ts` pass.
4. `graphify . --update` — Sync knowledge graph AST.
