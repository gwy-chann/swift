# Architecture Research & UX Decisions: SIAA-114 Modal UX Standardization

**Feature**: SIAA-114 Modal Close UX & Backdrop Dismissal Standardization  
**Date**: 2026-11-30  
**Status**: Approved  

---

## 1. Context & Problem Statement

Across the SWIFT application (POS, Inventory, Rates, User Administration, and Staff Kiosk), modal dialogs exhibited two inconsistent and error-prone behaviors:
1. **Redundant Header 'X' Icons**: Modals with explicit 'Cancel', 'Close', or 'Dismiss' buttons in their action footers also included a top-right 'X' icon button. This created dual dismissal affordances, cluttering headers and generating unnecessary DOM elements.
2. **Accidental Backdrop Dismissal**: Clicking on the darkened backdrop overlay behind the modal triggered `onClose()`. In operational POS environments and complex multi-step admin forms (e.g., entering product costs, registering staff, setting up scanner pairing, or adjusting stock), accidental clicks on the backdrop resulted in unexpected loss of entered inputs and transaction interruption.

---

## 2. Industry Standards & WAI-ARIA Dialog Guidelines

### W3C WAI-ARIA Modal Dialog Pattern
- According to W3C WAI-ARIA 1.2 modal dialog practices:
  - An explicit action button (such as "Cancel", "Close", or "Dismiss") provides unambiguous visual affordance for sighted users and screen reader users alike.
  - Backdrop clicking to dismiss is commonly regarded as a mobile convenience for transient sheets, but for data entry dialogs and transaction confirmations, disabling backdrop dismissal is the recommended UX pattern to prevent catastrophic data loss.
  - The `Escape` key (`keydown` event) SHOULD close the dialog if the dialog is cancellable, providing power users and assistive technology users an intuitive escape hatch without requiring visual hunt-and-click.

### SWIFT UX Conventions
- All primary user tasks in SWIFT operate in high-throughput or precision environments (mechanics, cashiers, store owners).
- Intentionality of dismissal is paramount: an action MUST require an explicit button press (`Cancel`/`Close`) or deliberate keyboard keystroke (`Escape`).

---

## 3. Modal Audit & Categorization Matrix

| # | Modal Component | File Location | Has Footer Button | Header 'X' Removal | Backdrop Click Disabled | Escape Key Support |
|---|-----------------|---------------|-------------------|--------------------|-------------------------|--------------------|
| 1 | Cash Tender Modal | `components/pos/cash-tender-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 2 | Customer Intake Modal | `components/pos/customer-intake-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 3 | Manager Override Modal | `components/pos/manager-override-modal.tsx` | Yes ("Cancel") | Remove 'X' | Ensure no backdrop `onClick` | Retain Escape |
| 4 | Staff POS Manager Override Modal | `components/staff/pos/manager-override-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Add Escape |
| 5 | Active Shift Guard Modal | `components/pos/active-shift-guard-modal.tsx` | Yes ("Dismiss") | Remove 'X' | Ensure no backdrop `onClick` | Retain Escape |
| 6 | Scanner Pairing Modal | `components/pos/scanner-pairing-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 7 | Thermal Receipt Modal | `components/pos/thermal-receipt-modal.tsx` | Yes ("Close") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 8 | Manual SKU Modal | `components/pos/scanner/manual-sku-modal.tsx` | Yes ("Cancel") | Remove Unicode `✕` | Remove backdrop `onClick` | Retain Escape |
| 9 | Unauthorized Role Modal | `components/pos/unauthorized-role-modal.tsx` | Yes ("Return to Staff Kiosk") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 10 | Product Registration Modal | `components/admin/inventory/product-registration-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 11 | Product Edit Modal | `components/admin/inventory/product-edit-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 12 | Stock Adjustment Modal | `components/admin/inventory/stock-adjustment-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |
| 13 | New Service Modal | `components/admin/rates/new-service-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Add Escape |
| 14 | Edit Service Modal | `components/admin/rates/edit-service-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Add Escape |
| 15 | Add Staff Modal | `components/admin/users/add-staff-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Add Escape |
| 16 | Edit Staff Modal | `components/admin/users/edit-staff-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Add Escape |
| 17 | Reset Credentials Modal | `components/admin/users/reset-credentials-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Add Escape |
| 18 | Admin Switch Modal | `components/staff/admin-switch-modal.tsx` | Yes ("Cancel") | Remove 'X' | Ensure no backdrop `onClick` | Retain Escape |
| 19 | Terminal Enrollment Modal | `components/staff/clock/terminal-enrollment-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Add Escape |
| 20 | Staff PIN Modal | `components/staff/clock/staff-pin-modal.tsx` | Yes ("Cancel") | Remove 'X' | Remove backdrop `onClick` | Retain Escape |

---

## 4. Technical Architecture Decisions

### ADR-114.1: Removal of Header 'X' Close Buttons
- **Decision**: In all modals where a footer action button (`Cancel`, `Close`, `Dismiss`) exists, eliminate the `<button ...><X ... /></button>` element from the header JSX.
- **Rationale**:
  - Eliminates redundant controls.
  - Improves header layout and vertical alignment, especially on mobile/tablet viewports where titles wrap.
  - Removes unused `X` imports from `lucide-react` if `X` is not used elsewhere in the component.

### ADR-114.2: Backdrop Pointer Interaction Neutralization
- **Decision**: Remove `onClick={onClose}` (or `onClick={handleClose}`) from backdrop overlay elements. Keep the backdrop overlay element strictly as a visual dimmer (`bg-black/50`, `bg-black/60 backdrop-blur-xs`, `aria-hidden="true"`).
- **Rationale**:
  - Protects against accidental dismissal and unintended data loss during complex forms and active transactions.
  - Consistent across both mouse and touch input devices.

### ADR-114.3: Standardized Escape Key Handler
- **Decision**: Ensure every modal attaches an `Escape` key event listener on `window` when `isOpen` is true, and cleans it up on unmount or when `isOpen` becomes false.
- **Pattern**:
  ```tsx
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);
  ```
- **Rationale**: Meets WCAG 2.1 AA keyboard accessibility without introducing backdrop click vulnerability.
