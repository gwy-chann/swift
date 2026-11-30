# Quickstart & Verification Guide: SIAA-121 VAT Recording & Integration

**Feature**: SIAA-121 VAT recording in transactions and integration into reports & analytics  
**Branch**: `feat/SIAA-121-vat-recording-transactions-reports-analytics`  

---

## 1. Automated Verification Commands

Run all verification suites inside the worktree (`swift/.worktrees/SIAA-121`):

```bash
# 1. Typecheck validation
npm run typecheck

# 2. Run POS and Receipt Tests
npm test -- lib/pos/__tests__/cash-tender.test.ts lib/pos/__tests__/thermal-receipt-modal.test.ts

# 3. Run Analytics and Accounting Export Tests
npm test -- lib/analytics/__tests__/export-utils.test.ts

# 4. Run Full POS Integration & Checkout RPC Tests
npm test -- lib/pos/__tests__/atomic-checkout-rpc.test.ts
```

---

## 2. Manual End-to-End Walkthrough

### Scenario A: Standard 12% VAT POS Checkout & Receipt Inspection
1. Navigate to POS Cashier (`/admin/pos` or `/staff/pos`).
2. Add an item or service to cart (e.g. Total Due = ₱1,120.00).
3. Click "Cash Tender" and tender ₱1,500.00 (or exact amount).
4. Click "Tender & Complete Sale".
5. In the Thermal Receipt Modal:
   - Verify `SUBTOTAL: ₱1,120.00`
   - Verify `VATABLE SALES: ₱1,000.00`
   - Verify `12% VAT: ₱120.00`
   - Verify `TOTAL DUE: ₱1,120.00`
   - Print or close the modal.

### Scenario B: Senior / PWD Statutory Tax-Exemption
1. Add an item to cart (e.g. ₱1,000.00).
2. Select "Senior Citizen / PWD" discount (20% statutory discount + VAT exempt).
3. Complete checkout.
4. In the Thermal Receipt Modal:
   - Verify `VAT-EXEMPT SALES: ₱800.00`
   - Verify `12% VAT: ₱0.00`
   - Verify `TOTAL DUE: ₱800.00`

### Scenario C: Reports & Analytics Output Tax Card & CSV Export
1. Navigate to `/admin/reports`.
2. Inspect the summary cards:
   - Confirm **Total Gross Revenue** is displayed.
   - Confirm new **Total VAT Collected (12% Output Tax)** card displays the accumulated VAT liability.
3. Click **Export CSV**.
4. Open the downloaded CSV file:
   - Confirm the columns: `Category, Units Sold, Gross Revenue, Vatable Sales, VAT Amount, COGS, Net Profit, Margin %`.
   - Confirm the summary row correctly sums total vatable sales and total VAT amount.
