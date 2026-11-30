# Technical Architecture Plan: SIAA-121 VAT Recording & Integration

**Feature**: SIAA-121 VAT recording in transactions and integration into reports & analytics  
**Branch**: `feat/SIAA-121-vat-recording-transactions-reports-analytics`  
**Date**: 2026-12-01  
**Status**: Ready for Implementation  

---

## 1. Architecture Overview & Component Boundaries

```mermaid
flowchart TD
    subgraph POS [Point of Sale Terminal]
        Cart[Hybrid Cart / Checkout] --> Calc[calculateVatBreakdown\nlib/pos/cash-tender.ts]
        Calc --> Action[processCheckoutAction\nlib/pos/actions.ts]
    end

    subgraph DB [PostgreSQL & Supabase]
        Action --> RPC[process_pos_checkout RPC]
        RPC --> TxTable[(public.transactions\nvatable_sales\nvat_amount\ntax_exempt_sales)]
    end

    subgraph Receipt [Receipt Generation]
        TxTable --> ReceiptMapper[mapDbTransactionToThermalReceipt]
        ReceiptMapper --> ReceiptModal[ThermalReceiptModal\ncomponents/pos/thermal-receipt-modal.tsx]
    end

    subgraph Reports [Reports & Analytics]
        TxTable --> PnlRPC[fetchCategoryPnl / pnl-cogs-utils]
        PnlRPC --> ReportsUI[AdminReportsClient\nTotal VAT Collected Card]
        PnlRPC --> CsvGen[generateAccountingCsvString\nlib/analytics/export-utils.ts]
    end
```

---

## 2. Layer-by-Layer Implementation Breakdown

### Layer 1: Database Migration & Schema
- Migration: `supabase/migrations/20261201000000_vat_transactions_recording.sql`
  - Alter `public.transactions` to add `vatable_sales`, `vat_amount`, and `tax_exempt_sales`.
  - Replace `process_pos_checkout` function to accept or auto-calculate VAT values and insert them.
- Prisma Schema: `prisma/schema.prisma`
  - Update `model Transaction` with `@map("vatable_sales")`, `@map("vat_amount")`, `@map("tax_exempt_sales")`.

### Layer 2: Domain Math & Validation Contracts
- `lib/pos/cash-tender.ts`:
  - Implement `calculateVatBreakdown(totalDue: number, discountType?: string | null): VatBreakdown`.
  - Invariant: `roundMoney(vatableSales + vatAmount + taxExemptSales) === roundMoney(totalDue)`.
- `lib/types/transaction.ts` & `lib/pos/contracts.ts`:
  - Add VAT fields to `DbTransaction`, `CheckoutPayload`, `ThermalReceiptData`.
  - Update Zod schemas with validation rules.

### Layer 3: Checkout Action & RPC Wiring
- `lib/pos/actions.ts`:
  - Pass VAT breakdown in `p_transaction` payload to Supabase RPC.
  - In fallback `executeMockCheckout`: compute VAT values and persist into local store/memory.
- `lib/pos/transaction-actions.ts`:
  - When querying recent transactions, normalize VAT fields (retroactively computing if missing).

### Layer 4: Thermal Receipt UI
- `components/pos/thermal-receipt-modal.tsx`:
  - Render VAT breakdown lines in Totals Breakdown section:
    - Vatable Sales (12%)
    - 12% VAT
    - VAT-Exempt Sales (if senior/pwd)
  - Ensure thermal print styling (`print:text-black`) and design token compliance.

### Layer 5: Reports & Analytics
- `lib/types/analytics.ts` & `lib/analytics/contracts.ts`:
  - Add `total_vat_collected` and `vat_amount` to KPI and P&L schemas.
- `lib/admin/pnl-cogs-utils.ts`:
  - Include VAT computations in mock and aggregated P&L data.
- `app/admin/reports/admin-reports-client.tsx`:
  - Add Summary Card for "Total Output Tax (VAT 12%)".
  - Clarify Gross Revenue vs Net Revenue.
- `lib/analytics/export-utils.ts`:
  - Add Vatable Sales and VAT Amount columns to CSV export.

---

## 3. Atomic Commit Plan

Following the atomic commit rules (`.agents/rules/atomic-commit.md`):
- **Commit 1 (Specs)**: `docs(specs): [SIAA-121] add specification, research, data model, plan, and contracts for VAT recording`
- **Commit 2 (Database & Schemas)**: `feat(db): [SIAA-121] add vatable_sales, vat_amount, and tax_exempt_sales to transactions schema and RPC`
- **Commit 3 (POS Domain & Checkout)**: `feat(pos): [SIAA-121] implement VAT calculation engine and checkout persistence`
- **Commit 4 (Receipt UI)**: `feat(receipt): [SIAA-121] display itemized 12% VAT and vatable sales breakdown on thermal receipt`
- **Commit 5 (Reports & Analytics)**: `feat(analytics): [SIAA-121] integrate output VAT card and CSV export columns in admin reports`
- **Commit 6 (Tasks & Sync)**: `docs(specs): [SIAA-121] complete implementation tasks and sync graphify AST`
