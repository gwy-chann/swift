# Quickstart & Verification Guide: SIAA-119 Modal Clean Header & Action Button Expansion

**Feature**: SIAA-119 Modal Clean Header & Equal-Width Action Buttons  
**Date**: 2026-12-01  
**Status**: Ready  

---

## 1. Overview & Verification Targets

This quickstart guides testing and validating the standardized modal layouts across all scoped Admin pages and POS views.

---

## 2. Verification Scenarios

### Scenario 1: Admin Rates & Labor Modals (`/admin/rates`)
1. Navigate to `/admin/rates` in the browser or run component unit/DOM tests.
2. Click **"Register New Service"** to open `NewServiceModal`:
   - Verify header has NO circular `+` icon badge; only text "Register New Workshop Service" and description.
   - Verify footer has two equal-width buttons: "Cancel" (left, 50% width) and "Register Service" (right, 50% width).
   - Verify NO `+` icon appears inside the "Register Service" button.
3. Click **"Edit"** on any existing service to open `EditServiceModal`:
   - Verify header has NO `<Wrench>` icon badge; only title and service code.
   - Verify footer has two equal-width buttons: "Cancel" and "Save Rate Changes" with NO save disk icon.

### Scenario 2: Admin Inventory Modals (`/admin/inventory`)
1. Navigate to `/admin/inventory`.
2. Click **"Add Product"** (`ProductRegistrationModal`):
   - Verify header has NO `<PlusCircle>` badge.
   - Verify footer buttons span 50/50 full width: "Cancel" and "Register Product" with NO icon.
3. Click **"Edit"** on a product (`ProductEditModal`):
   - Verify header has NO `<Package>` badge.
   - Verify footer buttons span 50/50 full width: "Cancel" and "Save Changes" with NO icon.
4. Click **"Adjust Stock"** (`StockAdjustmentModal`):
   - Verify header has NO `<SlidersHorizontal>` badge.
   - Verify footer buttons span 50/50 full width: "Cancel" and "Confirm Adjustment" with NO icon.

### Scenario 3: Admin Staff Modals (`/admin/users`)
1. Navigate to `/admin/users`.
2. Open `AddStaffModal`, `EditStaffModal`, and `ResetCredentialsModal`:
   - Verify headers have NO `<UserPlus>`, `<UserCheck>`, or `<KeyRound>` icon badges.
   - Verify footers feature 50/50 split equal-width buttons with NO embedded icons.

### Scenario 4: Cashier & POS Modals (`/admin/pos`, `/staff/pos`)
1. Open `CustomerIntakeModal`, `CashTenderModal`, `ManagerOverrideModal`, `ScannerPairingModal`, and `ManualSkuModal`:
   - Verify headers have NO icon badges or emoji glyphs.
   - Verify action buttons expand to 50/50 equal width with text-only styling.

---

## 3. Automated Verification Commands

```bash
# Verify TypeScript compile safety across all modified components
npx tsc --noEmit

# Run automated tests
npm test
```
