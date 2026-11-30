# Implementation Tasks: SIAA-121 VAT Recording & Integration

**Feature**: SIAA-121 VAT recording in transactions and integration into reports & analytics  
**Feature Branch**: `feat/SIAA-121-vat-recording-transactions-reports-analytics`  
**Date**: 2026-12-01  
**Status**: In Progress  

---

## Task Overview & Dependencies

```mermaid
flowchart TD
    T0[Phase 1: 8 SpecKit Artifacts] --> T1[Phase 2: Database Migration & Schema]
    T1 --> T2[Phase 3: POS Domain & Calculation Engine]
    T2 --> T3[Phase 4: POS Checkout Action & RPC Wiring]
    T3 --> T4[Phase 5: Thermal Receipt UI Breakdown]
    T4 --> T5[Phase 6: Reports & Analytics Output Tax Card & CSV]
    T5 --> T6[Phase 7: End-to-End Verification & Tests]
```

---

## Phase 1: Specifications & Contracts (Artifacts Gate)

- [x] **Task 1.1**: Author all 8 canonical SpecKit artifacts:
  - `spec.md`
  - `research.md`
  - `data-model.md`
  - `contracts/vat-contract.ts`
  - `checklists/requirements.md`
  - `plan.md`
  - `quickstart.md`
  - `tasks.md`

---

## Phase 2: Database Migration & Prisma Schema

- [x] **Task 2.1**: Author SQL migration `supabase/migrations/20261201000000_vat_transactions_recording.sql`:
  - Add columns `vatable_sales`, `vat_amount`, and `tax_exempt_sales` to `public.transactions`.
  - Update `process_pos_checkout` stored procedure to accept and record VAT figures.
- [x] **Task 2.2**: Update `prisma/schema.prisma` with `vatableSales`, `vatAmount`, and `taxExemptSales` on `model Transaction`.

---

## Phase 3: POS Domain Logic & Calculation Engine

- [x] **Task 3.1**: Implement `calculateVatBreakdown` in `lib/pos/cash-tender.ts` adhering to 12% BIR formula and senior/pwd exemption rules.
- [x] **Task 3.2**: Update types in `lib/types/transaction.ts` (`VatBreakdown`, `DbTransaction`, `CheckoutPayload`, `ThermalReceiptData`).
- [x] **Task 3.3**: Update Zod validation contracts in `lib/pos/contracts.ts` and `mapDbTransactionToThermalReceipt`.

---

## Phase 4: POS Checkout Action & Transaction Actions

- [x] **Task 4.1**: Update `lib/pos/actions.ts`:
  - Compute VAT breakdown in `processCheckoutAction`.
  - Pass VAT fields in `p_transaction` payload to Supabase RPC.
  - Implement VAT calculations and persistence in `executeMockCheckout`.
- [x] **Task 4.2**: Update `lib/pos/transaction-actions.ts`:
  - Ensure query selects VAT fields and applies retroactive calculation for legacy records missing VAT.

---

## Phase 5: Customer Thermal Receipt UI

- [x] **Task 5.1**: Update `components/pos/thermal-receipt-modal.tsx`:
  - Render explicit lines for `VATABLE SALES (12%)`, `12% VAT`, and `VAT-EXEMPT SALES` in the Totals Breakdown section.
  - Ensure thermal print styling (`print:text-black`) and design tokens (`lib/tokens.ts`).

---

## Phase 6: Reports & Analytics Integration

- [x] **Task 6.1**: Update `lib/types/analytics.ts` and `lib/analytics/contracts.ts` with `total_vat_collected` and item-level VAT fields.
- [x] **Task 6.2**: Update `lib/admin/pnl-cogs-utils.ts` and `lib/analytics/rpc.ts` to aggregate VAT output tax.
- [x] **Task 6.3**: Update `app/admin/reports/admin-reports-client.tsx`:
  - Add summary card for "Total Output Tax (VAT 12%)".
  - Distinguish Gross Revenue vs Net Revenue.
- [x] **Task 6.4**: Update `lib/analytics/export-utils.ts` to output Vatable Sales and VAT Amount columns in accounting CSV export.

---

## Phase 7: Verification & Atomic Commits

- [x] **Task 7.1**: Write unit tests for `calculateVatBreakdown` and update existing POS tests.
- [x] **Task 7.2**: Write tests for CSV export with VAT columns in `lib/analytics/__tests__/export-utils.test.ts`.
- [x] **Task 7.3**: Execute `npm run typecheck` and full test suite.
- [x] **Task 7.4**: Execute Atomic Commits (Unit 1 to Unit 6) according to `.agents/rules/atomic-commit.md`.
