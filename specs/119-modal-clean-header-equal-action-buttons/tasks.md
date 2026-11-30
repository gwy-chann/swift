# Implementation Tasks: SIAA-119 Modal Clean Header & Equal-Width Action Buttons

**Feature**: SIAA-119 Modal Clean Header & Equal-Width Action Buttons  
**Feature Branch**: `feat/SIAA-119`  
**Date**: 2026-12-01  
**Status**: In Progress  

---

## Task Overview & Dependencies

```mermaid
flowchart TD
    T0[Task 0: Spec & Contracts] --> T1[Task 1: Admin Rates Modals]
    T0 --> T2[Task 2: Admin Inventory Modals]
    T0 --> T3[Task 3: Admin Staff Modals]
    T0 --> T4[Task 4: Cashier & POS Modals]
    T0 --> T5[Task 5: Kiosk & System Modals]
    T1 & T2 & T3 & T4 & T5 --> T6[Task 6: Verification & Tests]
```

---

## Phase 1: Setup & Architectural Contracts

- [x] **Task 1.1**: Create 8 canonical SpecKit artifacts for SIAA-119 (`spec.md`, `research.md`, `checklists/requirements.md`, `data-model.md`, `contracts/modal-layout-contract.ts`, `quickstart.md`, `plan.md`, `tasks.md`).

---

## Phase 2: Admin Rates Modals (`/admin/rates`)

- [x] **Task 2.1**: Update `components/admin/rates/new-service-modal.tsx`:
  - Remove `<Plus>` circular header badge container.
  - Remove `<Plus>` icon from "Register Service" button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.
- [x] **Task 2.2**: Update `components/admin/rates/edit-service-modal.tsx`:
  - Remove `<Wrench>` circular header badge container.
  - Remove `<Save>` icon from "Save Rate Changes" button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.

---

## Phase 3: Admin Inventory Modals (`/admin/inventory`)

- [x] **Task 3.1**: Update `components/admin/inventory/product-registration-modal.tsx`:
  - Remove `<PlusCircle>` header badge container.
  - Remove `<PlusCircle>` from submit button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.
- [x] **Task 3.2**: Update `components/admin/inventory/product-edit-modal.tsx`:
  - Remove `<Package>` header badge container.
  - Remove button icons from submit/action button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.
- [x] **Task 3.3**: Update `components/admin/inventory/stock-adjustment-modal.tsx`:
  - Remove `<SlidersHorizontal>` header badge container.
  - Remove `<Check>` icon from confirm button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.

---

## Phase 4: Admin Staff Modals (`/admin/users` & `/staff`)

- [x] **Task 4.1**: Update `components/admin/users/add-staff-modal.tsx`:
  - Remove `<UserPlus>` header badge container.
  - Remove `<UserPlus>` icon from provision button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.
- [x] **Task 4.2**: Update `components/admin/users/edit-staff-modal.tsx`:
  - Remove `<UserCheck>` header badge container.
  - Remove `<Save>` icon from save button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.
- [x] **Task 4.3**: Update `components/admin/users/reset-credentials-modal.tsx`:
  - Remove `<KeyRound>` header badge container.
  - Remove `<KeyRound>` icon from reset button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.
- [x] **Task 4.4**: Update `components/staff/admin-switch-modal.tsx`:
  - Remove `<ShieldCheck>` header badge container.
  - Remove `<Shield>` icon from switch button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
  - Remove unused Lucide imports.

---

## Phase 5: Cashier & POS Modals (`/admin/pos`, `/staff/pos`)

- [x] **Task 5.1**: Update `components/pos/customer-intake-modal.tsx`:
  - Remove header icon badge container.
  - Remove icon from submit button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
- [x] **Task 5.2**: Update `components/pos/cash-tender-modal.tsx`:
  - Remove header icon badge container.
  - Remove icon from tender button.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
- [x] **Task 5.3**: Update `components/pos/manager-override-modal.tsx` and `components/staff/pos/manager-override-modal.tsx`:
  - Remove header icon badge containers.
  - Remove icons from action buttons.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
- [x] **Task 5.4**: Update `components/pos/scanner-pairing-modal.tsx`:
  - Remove `<Smartphone>` header badge container.
  - Remove action button icons.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.
- [x] **Task 5.5**: Update `components/pos/scanner/manual-sku-modal.tsx`:
  - Remove `⌨️` header glyph.
  - Remove action button icons.
  - Expand footer buttons to equal width using `grid grid-cols-2 gap-3 w-full`.

---

## Phase 6: Kiosk & Operational Modals

- [x] **Task 6.1**: Update `components/pos/thermal-receipt-modal.tsx`:
  - Remove `<Printer>` icon from "Print Receipt" button.
  - Expand footer buttons (Close + Print) to equal width using `grid grid-cols-2 gap-3 w-full`.
- [x] **Task 6.2**: Update `components/pos/active-shift-guard-modal.tsx` and `components/pos/unauthorized-role-modal.tsx`:
  - Remove header icon badge containers.
  - Expand single action buttons to full width (`w-full`).
- [x] **Task 6.3**: Update `components/staff/clock/terminal-enrollment-modal.tsx` and `components/staff/clock/staff-pin-modal.tsx`:
  - Remove header icon badge containers.
  - Expand footer actions to equal width using `grid grid-cols-2 gap-3 w-full`.

---

## Phase 7: Verification & Atomic Commits

- [x] **Task 7.1**: Run TypeScript verification `npx tsc --noEmit` to ensure zero compilation or type errors.
- [x] **Task 7.2**: Run automated tests `npm test`.
- [x] **Task 7.3**: Create atomic commits following Conventional Commits format with Jira key `[SIAA-119]`.
- [ ] **Task 7.4**: Push branch and open Pull Request using `gh pr create`.
