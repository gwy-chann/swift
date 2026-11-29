# Feature Specification: SIAA-114 Modal Close UX & Backdrop Dismissal Standardization

**Feature Branch**: `feat/SIAA-114-modal-close-ux-standardization`  
**Created**: 2026-11-30  
**Status**: Draft  
**Input**: User description: "UI/UX: Remove redundant 'X' icons from modals with Cancel buttons and prevent backdrop click dismissal (SIAA-114)"

---

## Executive Summary & Purpose

Standardize dialog and modal dismissal behavior across the SWIFT application (POS, Admin Inventory, Admin Rates, Admin Users, and Staff Kiosk flows) by:
1. **Removing redundant top-right 'X' close icon buttons** on all modals that already provide explicit 'Cancel', 'Close', or 'Dismiss' action buttons in their action footer. This declutters modal headers and prevents confusing dual-path dismissal patterns.
2. **Preventing accidental backdrop dismissal**: Clicking on the dimmed backdrop overlay outside the modal dialog container MUST NOT dismiss or close the modal. This protects users against accidental touch or click slips that discard unsaved form inputs, staged cart items, or in-flight workflows.
3. **Preserving keyboard accessibility & explicit controls**: Modals must only close when the user explicitly clicks the designated 'Cancel', 'Close', or 'Dismiss' action button, or presses the Escape key (`Escape` key behavior maintained for WCAG AA compliance).

---

## User Scenarios & Testing

### User Story 1 - Accidental Backdrop Click Protection (Priority: P1)

As a cashier or inventory manager working with complex modal forms (e.g., Cash Tender, Customer Intake, Product Registration, Stock Adjustment),
I want the modal dialog to remain open when I accidentally click outside the modal dialog on the darkened backdrop,
So that I do not accidentally lose my entered data, form validation state, or active transaction progress.

**Why this priority**:
High risk of data loss and operational frustration during rapid counter transactions or multi-field inventory entries.

**Independent Test**:
Open any modal (e.g., Cash Tender Modal or Product Registration Modal), enter partial form values, click anywhere on the dimmed background backdrop overlay, and verify that the modal stays open and all state is preserved.

**Acceptance Scenarios**:
1. **Given** an open Cash Tender modal with a partially entered cash amount, **When** the user clicks on the backdrop overlay surrounding the modal container, **Then** the modal MUST remain open and the entered cash amount MUST NOT be cleared.
2. **Given** an open Product Registration or Stock Adjustment modal with input fields filled, **When** the user clicks on the backdrop overlay, **Then** the modal MUST remain open without form submission or dismissal.
3. **Given** an open Staff PIN or Terminal Enrollment modal, **When** the user clicks outside the modal dialog card on the background backdrop, **Then** the modal MUST NOT close.

---

### User Story 2 - Decluttered Modal Header & Single Dismiss Action Path (Priority: P1)

As an application user interacting with a modal that features an explicit 'Cancel', 'Close', or 'Dismiss' button in its action footer,
I want the header to be clean and free of redundant 'X' icon close buttons,
So that there is a single, clear, unambiguous action path to dismiss or cancel the modal.

**Why this priority**:
Dual dismiss options (an 'X' in the header AND a 'Cancel' button in the footer) create visual noise, header crowding, and inconsistent affordances across different views.

**Independent Test**:
Inspect all scoped modals across POS, Admin, and Staff portals. Verify that headers contain only descriptive branding/iconography, title, and subtitle, with no 'X' close button present when an explicit footer button exists.

**Acceptance Scenarios**:
1. **Given** any modal with an explicit 'Cancel' / 'Close' / 'Dismiss' button in its action footer, **When** the modal renders, **Then** the top-right header area MUST NOT contain an 'X' icon or close button.
2. **Given** any modal with an explicit 'Cancel' / 'Close' / 'Dismiss' button in its action footer, **When** the user clicks the footer 'Cancel' / 'Close' / 'Dismiss' button, **Then** the modal closes cleanly and invokes the standard `onClose` callback.
3. **Given** a confirmation or info modal with a single 'Close' action button in the footer (such as Thermal Receipt Modal or Active Shift Guard Modal), **When** viewed on screen, **Then** dismissal is performed exclusively via the footer action button or keyboard `Escape`.

---

### User Story 3 - Keyboard Accessibility & Escape Key Consistency (Priority: P2)

As a keyboard or assistive technology user navigating modal dialogs,
I want consistent keyboard accessibility so that pressing the `Escape` key reliably cancels/dismisses the modal,
So that standard WCAG 2.1 AA dialog ergonomics are preserved without requiring mouse interaction.

**Why this priority**:
WCAG 2.1 AA dialog compliance requires keyboard users to have an intentional, standard mechanism to exit a dialog without being trapped.

**Independent Test**:
Open each modal, press the `Escape` key on the keyboard, and verify that the modal cleanly calls `onClose`.

**Acceptance Scenarios**:
1. **Given** any modal currently open and focused, **When** the user presses the `Escape` key on their physical keyboard, **Then** the modal MUST dismiss and execute `onClose`.
2. **Given** a modal that is closed (`isOpen === false`), **When** the user presses the `Escape` key, **Then** no extraneous close handlers or side-effects are triggered.

---

## Edge Cases

- **Rapid Multiple Clicks**: Rapidly clicking on the backdrop overlay must produce zero side-effects and must never trigger close events or event bubbling into underlying page elements.
- **Form Submitting State**: When a modal is in a submitting/processing state (`isSubmitting === true` or `isProcessing === true`), clicking Cancel should be disabled according to existing component props, and backdrop click must continue to do nothing.
- **Nested Focus / Scrollbar Drag**: Clicking or dragging a scrollbar inside a scrollable modal container (e.g., long Product Registration form) must never register as a backdrop click or trigger modal dismissal.
- **Mobile Viewport Touch**: Tapping outside the modal container on touch displays must not dismiss the modal.

---

## Requirements

### Functional Requirements

- **FR-001**: System MUST remove the top-right 'X' icon close button from all modals that possess an explicit 'Cancel', 'Close', or 'Dismiss' button in their action footer.
- **FR-002**: System MUST disable backdrop click dismissal on all modal dialog backdrop overlays (`onClick={onClose}` removed from backdrop `<div>` or `<dialog>`).
- **FR-003**: System MUST confine modal dismissal to explicit action button clicks (`Cancel`, `Close`, `Dismiss`) and keyboard `Escape` key presses.
- **FR-004**: System MUST ensure all scoped POS modals adhere to the standardized dismissal pattern:
  - Cash Tender Modal (`components/pos/cash-tender-modal.tsx`)
  - Customer Intake Modal (`components/pos/customer-intake-modal.tsx`)
  - Manager Override Modal (`components/pos/manager-override-modal.tsx`)
  - Active Shift Guard Modal (`components/pos/active-shift-guard-modal.tsx`)
  - Scanner Pairing Modal (`components/pos/scanner-pairing-modal.tsx`)
  - Thermal Receipt Modal (`components/pos/thermal-receipt-modal.tsx`)
  - Manual SKU Modal (`components/pos/scanner/manual-sku-modal.tsx`)
  - Unauthorized Role Modal (`components/pos/unauthorized-role-modal.tsx`)
  - Staff POS Manager Override Modal (`components/staff/pos/manager-override-modal.tsx`)
- **FR-005**: System MUST ensure all scoped Admin Inventory & Rates modals adhere to the standardized dismissal pattern:
  - Product Registration Modal (`components/admin/inventory/product-registration-modal.tsx`)
  - Product Edit Modal (`components/admin/inventory/product-edit-modal.tsx`)
  - Stock Adjustment Modal (`components/admin/inventory/stock-adjustment-modal.tsx`)
  - New Service Modal (`components/admin/rates/new-service-modal.tsx`)
  - Edit Service Modal (`components/admin/rates/edit-service-modal.tsx`)
- **FR-006**: System MUST ensure all scoped Admin Users & Auth / Staff modals adhere to the standardized dismissal pattern:
  - Add Staff Modal (`components/admin/users/add-staff-modal.tsx`)
  - Edit Staff Modal (`components/admin/users/edit-staff-modal.tsx`)
  - Reset Credentials Modal (`components/admin/users/reset-credentials-modal.tsx`)
  - Admin Switch Modal (`components/staff/admin-switch-modal.tsx`)
  - Terminal Enrollment Modal (`components/staff/clock/terminal-enrollment-modal.tsx`)
  - Staff PIN Modal (`components/staff/clock/staff-pin-modal.tsx`)
- **FR-007**: System MUST maintain or implement `Escape` key listener on all audited modals to ensure standard WCAG 2.1 AA keyboard dismissal.

### Key Entities

- **ModalDialog**: UI container component rendering an overlay backdrop, content card, header, body/form, and action footer.
- **ModalBackdrop**: Dimmed overlay surface (`bg-black/50`, `bg-black/60 backdrop-blur-xs`) that blocks pointer events to background content while preventing backdrop click dismissal.
- **ModalActionFooter**: Container hosting primary (`Submit`, `Confirm`, `Save`, `Enroll`) and secondary (`Cancel`, `Close`, `Dismiss`) button controls.

---

## Success Criteria

### Measurable Outcomes

- **SC-001**: 100% of audited modals (20 modals across POS, Admin Inventory/Rates, Admin Users, and Staff) have zero redundant 'X' close buttons in headers when an explicit footer action button exists.
- **SC-002**: 100% of audited modals do not dismiss when clicking on the backdrop overlay.
- **SC-003**: 100% of audited modals dismiss predictably when the user clicks the explicit footer action button.
- **SC-004**: 100% of audited modals support `Escape` key keyboard dismissal for accessible keyboard navigation.
- **SC-005**: Zero regressions in modal functionality, form submission, validation error displays, or existing test suites.

---

## Assumptions

- Modals with only an 'X' button and no footer buttons (if any) would keep their 'X' button, but all audited modals in SWIFT possess explicit action buttons (`Cancel`, `Close`, `Dismiss`).
- Navigation drawers (such as `components/admin/admin-mobile-drawer.tsx` and `components/staff/staff-mobile-drawer.tsx`) are slide-over sidebars rather than standard dialog cards and do not feature footer Cancel buttons; they retain their close mechanisms.
- All modal styling strictly adheres to SWIFT design tokens (`bg-bg-surface`, `border-border`, `text-text-primary`, etc.) without arbitrary colors.
