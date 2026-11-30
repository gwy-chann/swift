# Architecture Research & UX Decisions: SIAA-119 Modal Clean Header & Equal-Width Action Buttons

**Feature**: SIAA-119 Modal Clean Header & Action Button Expansion  
**Date**: 2026-12-01  
**Status**: Approved  

---

## 1. Context & Problem Statement

Across the SWIFT application (POS, Inventory, Rates, User Administration, and Staff Kiosk), modal dialogs previously exhibited visual inconsistencies in two key areas:
1. **Header Clutter from Decorative Icon Badges**: Modal headers frequently featured large circular or square icon badges (e.g. `<Plus>`, `<Wrench>`, `<Package>`, `<SlidersHorizontal>`, `<UserPlus>`, etc.) positioned adjacent to the dialog title. While well-intentioned, these icons added redundant visual clutter and reduced the horizontal space available for descriptive dialog titles and subtitles on small screens and POS terminals.
2. **Asymmetric & Auto-Width Footer Buttons**: Action footers typically right-aligned buttons with intrinsic `px-4 py-2` auto-widths and embedded icons (`<Plus>`, `<Save>`, `<Check>`, etc.). This caused uneven visual weighting (the primary button was often small or cramped), inconsistent tap targets on touchscreen POS terminals, and visual imbalance where most of the modal footer remained empty whitespace.

---

## 2. Industry Standards & Design System Alignment

### Text-First Header Ergonomics
- In modern enterprise and POS design systems (Shopify Polaris, Stripe Dashboard, Material 3, Tailwind UI), dialog headers prioritize high legibility:
  - Clean typography without preceding glyphs or iconography directs immediate focus to the dialog intent.
  - Subtitles provide essential contextual information (e.g., service codes, auto-assigned IDs, unit descriptions) without horizontal collision.

### 50/50 Dual Action Footer Grid
- For transactional and operational dialogs with two explicit actions (Cancel vs. Confirm/Submit):
  - A symmetrical grid layout (`grid grid-cols-2 gap-3` or `flex w-full [&>button]:flex-1`) provides balanced visual anchor points.
  - Cancel is placed on the left using a secondary/neutral visual treatment (`bg-bg-surface hover:bg-bg-hover text-text-secondary border border-border`).
  - The primary action is placed on the right using the prominent primary accent fill (`bg-primary hover:bg-primary-hover text-text-light font-bold`).
  - Text-only buttons eliminate iconography ambiguity and ensure clean, centered text alignment across all locales and device sizes.

---

## 3. Modal Audit & Layout Transformation Matrix

| # | Modal Component | File Location | Existing Header Icon | Existing Button Icons | Footer Transformation |
|---|-----------------|---------------|----------------------|-----------------------|-----------------------|
| 1 | `NewServiceModal` | `components/admin/rates/new-service-modal.tsx` | `<Plus>` badge (w-8 h-8) | `<Plus>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 2 | `EditServiceModal` | `components/admin/rates/edit-service-modal.tsx` | `<Wrench>` badge (w-8 h-8) | `<Save>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 3 | `ProductRegistrationModal` | `components/admin/inventory/product-registration-modal.tsx` | `<PlusCircle>` badge (w-9 h-9) | `<PlusCircle>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 4 | `ProductEditModal` | `components/admin/inventory/product-edit-modal.tsx` | `<Package>` badge (w-9 h-9) | Check/Save icon in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 5 | `StockAdjustmentModal` | `components/admin/inventory/stock-adjustment-modal.tsx` | `<SlidersHorizontal>` badge | `<Check>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 6 | `AddStaffModal` | `components/admin/users/add-staff-modal.tsx` | `<UserPlus>` badge (w-9 h-9) | `<UserPlus>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 7 | `EditStaffModal` | `components/admin/users/edit-staff-modal.tsx` | `<UserCheck>` badge (w-9 h-9) | `<Save>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 8 | `ResetCredentialsModal` | `components/admin/users/reset-credentials-modal.tsx` | `<KeyRound>` badge (w-9 h-9) | `<KeyRound>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 9 | `AdminSwitchModal` | `components/staff/admin-switch-modal.tsx` | `<ShieldCheck>` badge | `<ArrowRight>` / `<Shield>` in Submit | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 10 | `CashTenderModal` | `components/pos/cash-tender-modal.tsx` | `<Banknote>` badge | Icon in Tender button | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 11 | `CustomerIntakeModal` | `components/pos/customer-intake-modal.tsx` | `<ClipboardList>` badge | Icon in Submit button | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 12 | `ManagerOverrideModal` (POS) | `components/pos/manager-override-modal.tsx` | `<ShieldAlert>` badge | Icon in Authorize button | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 13 | `ManagerOverrideModal` (Staff) | `components/staff/pos/manager-override-modal.tsx` | `<ShieldAlert>` badge | Icon in Authorize button | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 14 | `ScannerPairingModal` | `components/pos/scanner-pairing-modal.tsx` | `<Smartphone>` badge | Icon in action button | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 15 | `ManualSkuModal` | `components/pos/scanner/manual-sku-modal.tsx` | Unicode `⌨️` | Icon in Add button | Header emoji removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 16 | `ActiveShiftGuardModal` | `components/pos/active-shift-guard-modal.tsx` | `<Clock>` badge | None | Header icon removed; single Dismiss button expanded to full width (`w-full`) |
| 17 | `ThermalReceiptModal` | `components/pos/thermal-receipt-modal.tsx` | None | `<Printer>` in Print button | Button icons removed; footer to `grid grid-cols-2 gap-3` (Close + Print) |
| 18 | `UnauthorizedRoleModal` | `components/pos/unauthorized-role-modal.tsx` | `<ShieldAlert>` badge | None | Header icon removed; single action button expanded to full width (`w-full`) |
| 19 | `TerminalEnrollmentModal` | `components/staff/clock/terminal-enrollment-modal.tsx` | `<Laptop>` badge | Icon in Bind button | Header icon removed; button icon removed; footer to `grid grid-cols-2 gap-3` |
| 20 | `StaffPinModal` | `components/staff/clock/staff-pin-modal.tsx` | Badge / pin icon | None | Header icon removed; footer buttons (Clear / Cancel) standardized |

---

## 4. Architectural & Layout Decisions

### ADR-119.1: Universal Elimination of Header Icon Badges
- **Decision**: In all scoped modal headers, completely eliminate the decorative icon container `<div>` that wraps Lucide icons or emojis.
- **Rationale**:
  - Direct focus to title and subtitle text hierarchy.
  - Eliminates vertical alignment glitches when headers wrap on mobile viewports.
  - Clean, professional, modern design aesthetic.

### ADR-119.2: 50/50 Dual Action Button Grid Layout
- **Decision**: Modal footers containing two buttons (Cancel + Primary Action) MUST use `grid grid-cols-2 gap-3 w-full` (or `flex w-full gap-3 [&>button]:flex-1`).
- **Rationale**:
  - Perfect equal distribution of clickable area.
  - No awkward wrapping or unequal sizing.
  - Symmetrical visual grounding at the base of the dialog card.

### ADR-119.3: Text-Only Action Buttons
- **Decision**: All icons inside modal action buttons (such as `<Plus>`, `<Wrench>`, `<Save>`, `<Check>`, etc.) MUST be removed. Loading spinners during active submission remain permitted.
- **Rationale**:
  - Eliminates visual noise.
  - Prevents icon-text misalignment.
  - Keeps button text centered and legible.
