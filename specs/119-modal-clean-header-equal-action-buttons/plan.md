# Implementation Plan: SIAA-119 Modal Clean Header & Action Button Expansion

**Feature**: SIAA-119 Modal Clean Header & Equal-Width Action Buttons  
**Feature Branch**: `feat/SIAA-119`  
**Date**: 2026-12-01  
**Status**: Ready  

---

## Technical Context & Constraints

- **Repository**: SWIFT POS & Inventory Management System (`swift/`)
- **Framework**: Next.js 15+ (App Router), React 19, TypeScript 5, Tailwind CSS v4.
- **Design System**: Semantic design tokens from `app/globals.css` and `lib/tokens.ts` (zero hardcoded hex/RGB colors).
- **Constitutional Principles**:
  - Principle I: Semantic Design Tokens & Zero Hardcoded Colors (NON-NEGOTIABLE).
  - Principle II: Single Source of Truth & Specification Fidelity.
  - Principle III: Type-Safe Data Architecture & Domain Integrity.
  - Principle IV: Test-First Quality & Contract Verification.
  - Principle V: Server-First Performance & Accessibility Standards (WCAG 2.1 AA Target Size minimum 40px).

---

## Constitution Check

| Principle | Check | Status |
|-----------|-------|--------|
| I. Semantic Tokens | Uses `bg-bg-surface`, `bg-bg-hover`, `border-border`, `text-text-primary`, `bg-primary`, `text-text-light` | PASS |
| II. Single Source of Truth | Conforms to Jira SIAA-119 requirements and site map | PASS |
| III. Type Safety | Verified via `tsc --noEmit` | PASS |
| IV. Test Verification | Existing and updated tests must pass | PASS |
| V. Accessibility & Performance | Equal-width touch targets (minimum 40px height), Escape key retained, backdrop inert | PASS |

---

## Component Migration Phases

### Phase A: Admin Rates Modals (`components/admin/rates/`)
1. `new-service-modal.tsx`:
   - Remove `<Plus>` header badge container.
   - Remove `<Plus>` from "Register Service" button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
2. `edit-service-modal.tsx`:
   - Remove `<Wrench>` header badge container.
   - Remove `<Save>` from "Save Rate Changes" button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.

### Phase B: Admin Inventory Modals (`components/admin/inventory/`)
1. `product-registration-modal.tsx`:
   - Remove `<PlusCircle>` header badge container.
   - Remove `<PlusCircle>` from Submit button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
2. `product-edit-modal.tsx`:
   - Remove `<Package>` header badge container.
   - Remove `<Save>`/check from Submit button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
3. `stock-adjustment-modal.tsx`:
   - Remove `<SlidersHorizontal>` header badge container.
   - Remove `<Check>` from Confirm button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.

### Phase C: Admin Staff & Access Control Modals (`components/admin/users/` & `components/staff/`)
1. `add-staff-modal.tsx`:
   - Remove `<UserPlus>` header badge container.
   - Remove `<UserPlus>` from Provision button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
2. `edit-staff-modal.tsx`:
   - Remove `<UserCheck>` header badge container.
   - Remove `<Save>` from Save button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
3. `reset-credentials-modal.tsx`:
   - Remove `<KeyRound>` header badge container.
   - Remove `<KeyRound>` from Reset button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
4. `admin-switch-modal.tsx`:
   - Remove `<ShieldCheck>` header badge container.
   - Remove `<Shield>` from Switch button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.

### Phase D: Cashier & POS Operational Modals (`components/pos/`)
1. `customer-intake-modal.tsx`:
   - Remove header icon badge container.
   - Remove button icons from submit/action.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
2. `cash-tender-modal.tsx`:
   - Remove header icon badge container.
   - Remove button icon from Tender button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
3. `manager-override-modal.tsx` (in both `components/pos/` and `components/staff/pos/`):
   - Remove header icon badge container.
   - Remove button icon from Authorize button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
4. `scanner-pairing-modal.tsx`:
   - Remove header icon badge container.
   - Remove button icons.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
5. `manual-sku-modal.tsx`:
   - Remove `⌨️` header glyph.
   - Remove button icons.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
6. `thermal-receipt-modal.tsx`:
   - Remove button icon `<Printer>` from Print Receipt button.
   - Update footer to `grid grid-cols-2 gap-3 w-full`.
7. `active-shift-guard-modal.tsx`, `unauthorized-role-modal.tsx`:
   - Remove header icon badge containers.
   - Expand single action button to full width (`w-full`).
8. `terminal-enrollment-modal.tsx`, `staff-pin-modal.tsx`:
   - Remove header icon badge containers.
   - Standardize footer actions to full/equal width.
