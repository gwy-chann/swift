# Implementation Plan: SIAA-114 Modal UX & Backdrop Dismissal Standardization

**Feature**: SIAA-114 Modal Close UX & Backdrop Dismissal Standardization  
**Branch**: `feat/SIAA-114-modal-close-ux-standardization`  
**Date**: 2026-11-30  
**Status**: Ready for Implementation  

---

## 1. Technical Architecture & Component Scope

This plan covers standardizing all modal dialog components across three functional zones:
- **Zone 1: POS Modals** (8 components)
- **Zone 2: Admin Inventory & Rates Modals** (5 components)
- **Zone 3: Admin Users, Auth & Staff Kiosk Modals** (6 components)
- Plus automated verification contract test suite.

---

## 2. Component Modification Inventory

### Zone 1: POS Modals
1. `components/pos/cash-tender-modal.tsx`:
   - Remove `<button onClick={onClose} aria-label="Close payment modal"><X ... /></button>` from header.
   - Remove `onClick={onClose}` from backdrop `<div>`.
   - Remove unused `X` import from `lucide-react`.
   - Retain existing `Escape` key listener.
2. `components/pos/customer-intake-modal.tsx`:
   - Remove `<button onClick={onClose} aria-label="Close dialog"><X ... /></button>` from header.
   - Remove `onClick={onClose}` from backdrop `<div>`.
   - Remove unused `X` import.
   - Retain existing `Escape` key listener.
3. `components/pos/manager-override-modal.tsx`:
   - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
   - Confirm no backdrop `onClick`.
   - Remove unused `X` import.
   - Retain existing `Escape` key listener.
4. `components/staff/pos/manager-override-modal.tsx`:
   - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
   - Remove `onClick={onClose}` from backdrop `<div>`.
   - Remove unused `X` import.
   - Add standard `Escape` key listener.
5. `components/pos/active-shift-guard-modal.tsx`:
   - Remove `<button onClick={onClose} aria-label="Close active shift guard modal"><X ... /></button>` from header.
   - Confirm no backdrop `onClick`.
   - Remove unused `X` import.
   - Retain existing `Escape` key listener.
6. `components/pos/scanner-pairing-modal.tsx`:
   - Remove `<button onClick={onClose} aria-label="Close pairing modal"><X ... /></button>` from header.
   - Remove `onClick={onClose}` from backdrop `<div>`.
   - Remove unused `X` import.
   - Retain existing `Escape` key listener.
7. `components/pos/thermal-receipt-modal.tsx`:
   - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
   - Remove `onClick={onClose}` from backdrop `<div>`.
   - Remove unused `X` import.
   - Retain existing `Escape` key listener.
8. `components/pos/scanner/manual-sku-modal.tsx`:
   - Remove `<button onClick={handleClose} ...>✕</button>` from header.
   - Remove `onClick={handleClose}` from backdrop `<div>`.
   - Retain existing `Escape` key listener.
9. `components/pos/unauthorized-role-modal.tsx`:
   - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
   - Remove `onClick={onClose}` from backdrop `<div>`.
   - Remove unused `X` import.
   - Retain existing `Escape` key listener.

### Zone 2: Admin Inventory & Rates Modals
10. `components/admin/inventory/product-registration-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Retain existing `Escape` key listener.
11. `components/admin/inventory/product-edit-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Retain existing `Escape` key listener.
12. `components/admin/inventory/stock-adjustment-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Retain existing `Escape` key listener.
13. `components/admin/rates/new-service-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Add standard `Escape` key listener.
14. `components/admin/rates/edit-service-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Add standard `Escape` key listener.

### Zone 3: Admin Users & Staff Kiosk Modals
15. `components/admin/users/add-staff-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Add standard `Escape` key listener.
16. `components/admin/users/edit-staff-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Add standard `Escape` key listener.
17. `components/admin/users/reset-credentials-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Add standard `Escape` key listener.
18. `components/staff/admin-switch-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Confirm no backdrop `onClick`.
    - Remove unused `X` import.
    - Retain existing `Escape` key listener.
19. `components/staff/clock/terminal-enrollment-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Add standard `Escape` key listener.
20. `components/staff/clock/staff-pin-modal.tsx`:
    - Remove `<button onClick={onClose} ...><X ... /></button>` from header.
    - Remove `onClick={onClose}` from backdrop `<div>`.
    - Remove unused `X` import.
    - Retain existing `Escape` key listener.

---

## 3. Test Strategy & Verification Plan

1. **Automated Structural & Behavioral Contract Tests**:
   - Create `lib/modal/__tests__/modal-standardization.test.ts` to statically inspect and test the components against the contracts defined in `modal-ux.contract.ts`.
   - Verify:
     - No header close buttons with `X` or `✕`.
     - No backdrop elements with `onClick`.
     - Presence of footer `Cancel` / `Close` / `Dismiss` button.
     - Presence of `Escape` keyboard handling.
2. **TypeScript Compilation & ESLint**:
   - `npx tsc --noEmit`
   - `npm run lint`
3. **Existing Regression Tests**:
   - Run existing unit test suites to ensure no regressions in modal-related actions or store interactions.

---

## 4. Constitutional Compliance & Atomic Commit Breakdown

Following `.agents/rules/atomic-commit.md`:
- **Unit 1: Specification & Design artifacts**
  - Commit: `docs(specs): [SIAA-114] define modal close UX and backdrop standardization specification`
- **Unit 2: Contract definitions & Test suite**
  - Commit: `test(ui): [SIAA-114] add modal standardization contract tests and validation suite`
- **Unit 3: POS Modals Standardization**
  - Commit: `feat(pos): [SIAA-114] remove header X buttons and disable backdrop click in POS modals`
- **Unit 4: Admin Inventory & Rates Modals Standardization**
  - Commit: `feat(inventory): [SIAA-114] remove header X buttons and disable backdrop click in admin modals`
- **Unit 5: Admin Users & Staff Kiosk Modals Standardization**
  - Commit: `feat(staff): [SIAA-114] remove header X buttons and disable backdrop click in staff and auth modals`
- **Unit 6: Tasks Completion & Graphify Sync**
  - Commit: `docs(specs): [SIAA-114] complete modal standardization tasks and sync graphify AST`
