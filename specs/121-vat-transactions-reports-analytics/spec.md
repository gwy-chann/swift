# Feature Specification: SIAA-121 VAT Recording in Transactions & Reports/Analytics Integration

**Feature Branch**: `feat/SIAA-121-vat-recording-transactions-reports-analytics`  
**Created**: 2026-12-01  
**Status**: In Progress  
**Input**: Jira Issue: [SIAA-121](https://the-three-devsketeers.atlassian.net/browse/SIAA-121) - "feat(finance): VAT recording in transactions and integration into reports & analytics"

---

## Executive Summary & Problem Statement

During the defense panel evaluation, the panel emphasized that Value Added Tax (VAT) must be present on official customer receipts. To ensure complete accounting integrity, prevent domain-level discrepancies, and meet Bureau of Internal Revenue (BIR) expectations:
- VAT must **not** be merely a cosmetic string or hardcoded visual percentage on the receipt.
- VAT must be an end-to-end tracked financial data point computed at checkout, recorded immutably in PostgreSQL transactions, reflected across thermal and digital receipts, summarized in administrative revenue analytics, and included in exported sales audit reports.
- Under Philippine tax law (National Internal Revenue Code § 106 & § 108, alongside RA 9994 and RA 10754):
  - Standard consumer retail/service pricing is VAT-inclusive at 12%.
  - Vatable Sales = $\text{Total Due} / 1.12$.
  - 12% VAT Amount = $\text{Total Due} - \text{Vatable Sales}$.
  - Senior Citizen & PWD transactions are statutory VAT-exempt ($\text{VAT} = 0$, $\text{Tax-Exempt Sales} = \text{Total Due}$).

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - POS Checkout VAT Computation & Persistence (Priority: P1)

As a cashier and shop owner processing sales at the terminal,  
I want the POS checkout engine to automatically compute the 12% VAT breakdown and persist `vatable_sales`, `vat_amount`, and `tax_exempt_sales` into the `transactions` table,  
so that every financial sale is immutably recorded with tax liabilities separated from net revenue.

**Why this priority**:  
Fundamental data persistence layer. Without database recording of tax values, receipt printing and reporting cannot maintain audit compliance.

**Independent Test**:  
Execute a POS transaction through checkout. Query the `transactions` table or inspect the checkout result payload to verify `vatable_sales`, `vat_amount`, and `tax_exempt_sales` are calculated correctly and saved.

**Acceptance Scenarios**:
1. **Given** an order with standard pricing is tendered at the cashier/POS without discounts,  
   **When** the payment is finalized for a total due of ₱1,120.00,  
   **Then** the transaction record persists `subtotal = 1120.00`, `total_due = 1120.00`, `vatable_sales = 1000.00`, `vat_amount = 120.00`, and `tax_exempt_sales = 0.00`.
2. **Given** an order is tendered with a Senior Citizen or PWD discount,  
   **When** payment is finalized,  
   **Then** the transaction persists `vatable_sales = 0.00`, `vat_amount = 0.00`, and `tax_exempt_sales = total_due`.
3. **Given** a zero-total or promotional order,  
   **When** finalized,  
   **Then** `vatable_sales = 0.00` and `vat_amount = 0.00`.

---

### User Story 2 - Thermal & Digital Customer Receipt Breakdown (Priority: P1)

As a customer or cashier reviewing an issued receipt,  
I want the printed thermal receipt and modal preview to display explicit breakdown lines for Vatable Sales, 12% VAT, and Total Amount,  
so that the receipt satisfies BIR receipt formatting standards and clarifies tax breakdown to customers.

**Why this priority**:  
Explicit pre-defense panel mandate. Visible proof of tax compliance for customer-facing documents.

**Independent Test**:  
Complete a checkout or view a historical transaction in the Thermal Receipt Modal. Inspect the Totals Breakdown section to verify the presence and styling of "VATABLE SALES (12%)", "VAT AMOUNT (12%)", and "TOTAL DUE".

**Acceptance Scenarios**:
1. **Given** a completed standard sale,  
   **When** the thermal receipt is displayed in the modal or sent to the thermal printer,  
   **Then** the receipt totals section displays:
     - `SUBTOTAL: ₱[subtotal]`
     - `DISCOUNT: -₱[discount]` (if applicable)
     - `VATABLE SALES: ₱[vatable_sales]`
     - `12% VAT: ₱[vat_amount]`
     - `TOTAL DUE: ₱[total_due]`
2. **Given** a senior citizen or PWD sale,  
   **When** the receipt is displayed,  
   **Then** it displays `VAT-EXEMPT SALES: ₱[tax_exempt_sales]` and `12% VAT: ₱0.00`.

---

### User Story 3 - Reports & Analytics: Net vs Gross Revenue & VAT Liability (Priority: P1)

As a shop administrator analyzing store profitability,  
I want Reports & Analytics to distinguish Gross Revenue (Gross Sales) from Net Revenue (Sales net of VAT) and surface Total VAT Collected,  
so that business performance metrics are not distorted by tax liabilities owed to the government.

**Why this priority**:  
Financial clarity for executive decision-making and accounting compliance. Gross revenue includes tax collections that must be remitted, not retained.

**Independent Test**:  
Navigate to `/admin/reports` and Executive Analytics. Confirm that KPI summary cards and tables present Gross Revenue, Net Revenue (Vatable Sales + Tax Exempt Sales), and Total VAT Collected.

**Acceptance Scenarios**:
1. **Given** an administrator views the Reports page (`/admin/reports`),  
   **When** viewing the Summary Cards for any time period (daily, weekly, monthly),  
   **Then** the UI displays:
     - Total Gross Revenue (includes VAT)
     - Total Net Revenue (exclusive of VAT)
     - Total VAT Collected (12% Output Tax)
2. **Given** historical transactions with recorded VAT,  
   **When** calculating total net profit and margin %,  
   **Then** margins are computed against net revenue rather than gross tax-inclusive sales.

---

### User Story 4 - Exportable Sales Audit Trail with Tax Breakdown (Priority: P2)

As a business accountant preparing monthly BIR returns,  
I want the downloadable CSV accounting export to include columns for Vatable Sales, 12% VAT, and Tax-Exempt Sales,  
so that audit trails can be ingested into external spreadsheets or accounting software without manual tax recalculation.

**Why this priority**:  
Enables smooth accounting handoffs and formal audit trail generation.

**Independent Test**:  
Click "Export CSV" on the Reports page. Open the downloaded CSV and verify header columns include `Vatable Sales`, `VAT (12%)`, and `Tax Exempt Sales`.

**Acceptance Scenarios**:
1. **Given** an admin exports the accounting CSV from `/admin/reports`,  
   **When** the file is generated,  
   **Then** the CSV contains columns: `Category, Units Sold, Gross Revenue, Vatable Sales, VAT Amount, COGS, Net Profit, Margin %`.
2. **Given** the summary total footer row in the CSV,  
   **When** reviewed,  
   **Then** it aggregates total Vatable Sales and total VAT Collected alongside Gross and Net Profit.

---

## Edge Cases

1. **Floating-point rounding discrepancies**:
   - $12\%$ VAT calculation must use half-up rounding (`roundMoney`) with 2 decimal precision.
   - Invariant: `vatable_sales + vat_amount + tax_exempt_sales === total_due` within ₱0.01 tolerance. Any rounding adjustment is absorbed into `vatable_sales`.
2. **Legacy transactions without VAT fields**:
   - For historical transactions created prior to SIAA-121 where `vatable_sales` is null or zero:
   - If `discount_type` is senior/pwd: treat as tax-exempt (`tax_exempt_sales = total_due`).
   - Otherwise: compute retroactive virtual breakdown `vatable_sales = round(total_due / 1.12, 2)`, `vat_amount = round(total_due - vatable_sales, 2)`.
3. **Pure service vs pure parts transactions**:
   - Both labor services and physical parts are subject to the standard 12% VAT under Philippine tax code unless specifically exempt.
4. **Offline / Fallback execution**:
   - Mock transactions and client-side store transactions must also calculate and persist VAT fields identically to Supabase RPC.

---

## Functional Requirements *(mandatory)*

- **FR-001**: System MUST compute `vatable_sales = round(total_due / 1.12, 2)` and `vat_amount = round(total_due - vatable_sales, 2)` for standard sales.
- **FR-002**: System MUST assign `vatable_sales = 0.00`, `vat_amount = 0.00`, and `tax_exempt_sales = total_due` when senior/pwd discount is active.
- **FR-003**: System MUST persist `vatable_sales`, `vat_amount`, and `tax_exempt_sales` in `public.transactions` database schema.
- **FR-004**: System MUST update `process_pos_checkout` PostgreSQL RPC to store VAT values during checkout atomic transaction.
- **FR-005**: Thermal Receipt Modal MUST render clear breakdown rows for Vatable Sales (₱) and 12% VAT (₱).
- **FR-006**: Reports page summary cards MUST render Total VAT Collected (12% Output Tax) and separate Gross vs Net Revenue.
- **FR-007**: CSV accounting export MUST include Vatable Sales and VAT Amount columns in itemized rows and footer summary.
