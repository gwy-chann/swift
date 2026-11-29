# Quickstart & Verification Guide: SIAA-114 Modal UX Standardization

**Feature**: SIAA-114 Modal Close UX & Backdrop Dismissal Standardization  
**Branch**: `feat/SIAA-114-modal-close-ux-standardization`  
**Date**: 2026-11-30  

---

## 1. Overview & Verification Objectives

This guide specifies how to verify that all modals in SWIFT:
1. Do NOT close when clicking anywhere on the dimmed background backdrop overlay.
2. Do NOT show redundant 'X' close buttons in their header when an explicit action button exists in the footer.
3. Cleanly close when clicking the explicit footer button ('Cancel', 'Close', or 'Dismiss').
4. Cleanly close when pressing the physical `Escape` key.

---

## 2. Automated Test Verification

Run the dedicated automated modal UX contract and static verification test:

```bash
# Run unit tests
npm test

# Run TypeScript compilation check
npx tsc --noEmit

# Run ESLint check
npm run lint
```

---

## 3. Manual Interactive Verification Walkthroughs

### Scenario A: POS Cash Tender Modal
1. Navigate to `/staff/pos`.
2. Add an item to the cart and click **Charge / Tender**.
3. The Cash Tender Modal appears.
4. **Header Check**: Confirm there is NO 'X' button in the top-right corner.
5. **Backdrop Check**: Click on the darkened area outside the modal card.
   - *Expected Result*: The modal remains open; the tender amount and state are preserved.
6. **Footer Check**: Click the **Cancel** button in the footer.
   - *Expected Result*: The modal closes cleanly.
7. Reopen the modal, press the `Escape` key.
   - *Expected Result*: The modal closes cleanly.

### Scenario B: Product Registration Modal (Admin Inventory)
1. Navigate to `/admin/inventory`.
2. Click **Add New Product**.
3. The Product Registration Modal opens.
4. **Header Check**: The header contains only the icon, title, and subtitle. No 'X' button.
5. Enter sample text in the SKU and Cost fields.
6. Click outside the modal on the dimmed backdrop.
   - *Expected Result*: The modal does not close; entered data remains intact.
7. Click the footer **Cancel** button.
   - *Expected Result*: The modal closes.

### Scenario C: Staff PIN & Terminal Enrollment Modals
1. Navigate to `/staff/clock`.
2. Trigger the Staff PIN modal or Terminal Enrollment modal.
3. Verify that clicking on the backdrop overlay does not dismiss the modal.
4. Verify that the header has no 'X' button.
5. Verify that clicking **Cancel** or pressing `Escape` dismisses the modal.

---

## 4. Modal Verification Matrix Summary

| Modal Area | Components Audited | Expected Behavior |
|------------|---------------------|-------------------|
| POS | Cash Tender, Customer Intake, Manager Override, Active Shift Guard, Scanner Pairing, Thermal Receipt, Manual SKU, Unauthorized Role | No header 'X', No backdrop click dismiss, Footer dismiss works, Escape key works |
| Admin Inventory & Rates | Product Registration, Product Edit, Stock Adjustment, New Service, Edit Service | No header 'X', No backdrop click dismiss, Footer dismiss works, Escape key works |
| Admin Users & Staff | Add Staff, Edit Staff, Reset Credentials, Admin Switch, Terminal Enrollment, Staff PIN | No header 'X', No backdrop click dismiss, Footer dismiss works, Escape key works |
