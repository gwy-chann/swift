# Architecture Research & Technical Decisions: SIAA-121 VAT Recording & Integration

**Feature**: SIAA-121 VAT recording in transactions and integration into reports & analytics  
**Branch**: `feat/SIAA-121-vat-recording-transactions-reports-analytics`  
**Date**: 2026-12-01  
**Status**: Approved  

---

## 1. Regulatory Context & Accounting Framework

In the Philippines, sales of goods and services by VAT-registered entities are governed by the National Internal Revenue Code (NIRC §§ 106 & 108):
1. **VAT-Inclusive Pricing Standard**: All retail prices displayed to customers in the catalog, cart, and POS are statutory gross VAT-inclusive prices.
2. **Standard 12% VAT Breakdown Formula**:
   $$\text{Vatable Sales} = \frac{\text{Total Due}}{1.12}$$
   $$\text{VAT Amount (Output Tax)} = \text{Total Due} - \text{Vatable Sales}$$
   *Rounding Rule*: Half-up rounding to 2 decimal places (`roundMoney`). To ensure precision, $\text{VAT Amount} = \text{Total Due} - \text{Vatable Sales}$ so that:
   $$\text{Vatable Sales} + \text{VAT Amount} \equiv \text{Total Due}$$
3. **Senior Citizen (RA 9994) & PWD (RA 10754) Exemption**:
   - Qualified senior citizens and persons with disabilities are legally exempt from the 12% Value Added Tax on eligible goods and services in addition to receiving their 20% discount.
   - For these transactions:
     $$\text{Vatable Sales} = 0.00$$
     $$\text{VAT Amount} = 0.00$$
     $$\text{Tax-Exempt Sales} = \text{Total Due}$$

---

## 2. Existing Schema Audit & Delta Analysis

### `public.transactions` Table
Existing schema in `supabase/migrations/20261014000000_pos_transactions.sql`:
- `subtotal NUMERIC(10, 2)`
- `discount_type TEXT`
- `discount_rate NUMERIC(5, 4)`
- `discount_amount NUMERIC(10, 2)`
- `total_due NUMERIC(10, 2)`
- `cash_tendered NUMERIC(10, 2)`
- `change_due NUMERIC(10, 2)`
- `payment_method TEXT`

**Additions Required**:
- `vatable_sales NUMERIC(10, 2) NOT NULL DEFAULT 0.00`
- `vat_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00`
- `tax_exempt_sales NUMERIC(10, 2) NOT NULL DEFAULT 0.00`

### `process_pos_checkout` RPC
In `supabase/migrations/20261014010000_process_pos_checkout_rpc.sql`:
- Currently only takes `subtotal`, `discount_amount`, `total_due`.
- Updates needed:
  1. Parse `vatable_sales`, `vat_amount`, and `tax_exempt_sales` from `p_transaction`.
  2. If missing in payload, calculate them dynamically inside the function using standard formulas before insertion.
  3. Insert into `public.transactions`.

### Fallback & In-Memory Store
In `lib/pos/actions.ts` (`executeMockCheckout` / `MOCK_TRANSACTIONS`):
- Compute `vatableSales`, `vatAmount`, and `taxExemptSales` when executing local mock checkouts and saving to memory.

---

## 3. Receipt Layout & UX Standardization

In `components/pos/thermal-receipt-modal.tsx`:
- Under Totals Breakdown:
  ```
  SUBTOTAL:                    ₱1,120.00
  DISCOUNT (SENIOR):             -₱224.00 (if applicable)
  VATABLE SALES:                 ₱1,000.00 (or ₱0.00 if exempt)
  12% VAT:                         ₱120.00 (or ₱0.00 if exempt)
  VAT-EXEMPT SALES:                  ₱0.00 (or ₱896.00 if senior/pwd)
  TOTAL DUE:                   ₱1,120.00
  ```
- Complies strictly with SWIFT design tokens (`text-text-primary`, `text-text-secondary`, `border-border`, `print:text-black`). Zero hardcoded hex/rgb.

---

## 4. Reports & Analytics Integration

In `app/admin/reports/admin-reports-client.tsx` & `lib/analytics/`:
- **Current Summary Cards**:
  1. Total Gross Revenue
  2. Cost of Goods (COGS)
  3. Net Gross Profit
  4. Overall Margin %
- **Enhanced Financial Matrix**:
  - Add **Total Output Tax (VAT 12%)** card:
    - Value: `formatCurrency(summary.total_vat_collected)`
    - Subtext: `Tax liability for BIR remittance`
    - Icon: `Receipt` or `PesoIcon`
  - Refine **Total Gross Revenue** vs **Net Sales**:
    - Value displays Gross Sales (`₱...`), subtext shows Net Sales (`₱... excluding VAT`).
  - Export CSV:
    - Update `generateAccountingCsvString` in `lib/analytics/export-utils.ts` to output:
      `Category, Units Sold, Gross Revenue, Vatable Sales, VAT Amount, COGS, Net Profit, Margin %`
