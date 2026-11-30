# Feature Specification: SIAA-119 Modal Clean Header & Equal-Width Action Buttons

**Feature Branch**: `feat/SIAA-119`  
**Created**: 2026-12-01  
**Status**: Draft  
**Input**: User description: "UI/UX: Remove all icons on modals and expand action buttons to equal width across Admin pages and system modals (https://the-three-devsketeers.atlassian.net/browse/SIAA-119)"

---

## Executive Summary & Purpose

Standardize all modal dialogs across the SWIFT application—specifically including all Admin pages (`/admin/*`) and core operational dialogs (`/admin/pos`, `/staff/pos`, `/admin/inventory`, `/admin/rates`, `/admin/users`, `/staff/clock`)—by:
1. **Removing all decorative icons on modals**:
   - Eliminate all decorative icon badges and icon containers preceding modal titles/subtitles (e.g., top-left circular or square icon badges like `<Plus>`, `<Wrench>`, `<Package>`, `<UserPlus>`, `<SlidersHorizontal>`, etc.).
   - Eliminate all decorative/action icons embedded inside modal action buttons (e.g., `+` in "Register Service", checkmarks, save disks, trash icons, sparkles) to deliver a clean, text-first, distraction-free interface.
2. **Expanding footer action buttons to equal width (50/50 split)**:
   - Modernize modal footers from right-aligned, auto-width button layouts to full-width dual button containers where both the Cancel button and the Primary confirmation/submit button expand to the exact same size (`grid grid-cols-2 gap-3` or `flex w-full [&>button]:flex-1`).
3. **Standardizing layout hierarchy and touch ergonomics**:
   - Consistent positioning: Cancel on the left, Primary action on the right.
   - Clear visual hierarchy: Cancel styled with secondary border/subtle background (`bg-bg-surface hover:bg-bg-hover text-text-secondary border border-border`), and Primary action styled with primary accent fill (`bg-primary hover:bg-primary-hover text-text-light font-bold`).
   - Touch targets maintain comfortable ergonomic sizing (minimum 40px height) and accessible focus states across desktop, tablet, and mobile viewports.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Clean, Text-First Modal Header Layout (Priority: P1)

As a workshop manager or cashier interacting with operational dialogs throughout the day,
I want modal headers to present clear, uncluttered text titles and subtitles without decorative icon containers or glyphs,
So that I can quickly read and comprehend the dialog's purpose without visual noise or redundant visual metaphors.

**Why this priority**:
In dense operational environments (inventory management, service catalog setup, employee administration, POS intake), unnecessary icons and badges crowd the header and distract from critical information such as item codes and employee roles.

**Independent Test**:
Open any scoped modal on an Admin page (e.g., `NewServiceModal`, `ProductRegistrationModal`, `AddStaffModal`) or cashier view (e.g., `CustomerIntakeModal`, `ScannerPairingModal`). Verify that the header contains only the title and subtitle, with zero icon badges, circular icon containers, or emojis preceding the text.

**Acceptance Scenarios**:
1. **Given** any modal on an Admin page or Cashier view is triggered, **When** the modal renders, **Then** the modal header MUST display only the title and subtitle with no icon badges, circular containers, or glyphs preceding the text.
2. **Given** a modal with an item code or subtitle (e.g., `EditServiceModal` with service code, `StockAdjustmentModal` with subtitle), **When** inspected, **Then** the text elements are aligned cleanly with standard left padding and no leading icon element.

---

### User Story 2 - Full-Width Equal-Size Footer Action Buttons (Priority: P1)

As an inventory clerk or admin user using mouse, keyboard, or touchscreen terminals,
I want the Cancel and Primary Action buttons in the modal footer to span the full width of the modal equally,
So that both primary and secondary options provide balanced visual weight, large clickable/tappable surface areas, and predictable spatial layout.

**Why this priority**:
Right-aligned auto-width buttons create small, irregular click targets that are difficult to tap accurately on touchscreens and make confirmation actions visually subordinate to empty footer whitespace.

**Independent Test**:
Open each scoped modal dialog, inspect the footer action buttons using browser developer tools or visual layout inspection, and verify that both the Cancel button and the Submit/Action button occupy equal 50% width (minus container gap) spanning the entire footer width.

**Acceptance Scenarios**:
1. **Given** a modal with dual action buttons (Cancel and Submit/Action), **When** rendered on screen, **Then** both buttons MUST expand to share equal width across the entire modal footer container (50% width each minus gap).
2. **Given** desktop, tablet, or mobile viewport sizes, **When** viewed, **Then** both expanded buttons maintain comfortable touch targets (minimum 40px height) and consistent horizontal/vertical padding.
3. **Given** a modal in submitting or processing state (`isSubmitting === true`), **When** the spinner renders, **Then** the primary button maintains its full 50% width without collapsing or shifting the layout.

---

### User Story 3 - Elimination of Icons on Modal Action Buttons (Priority: P1)

As an application user navigating modal dialogs,
I want action buttons (both Cancel and Primary Confirm/Submit) to display clean typography without embedded icons,
So that buttons convey clear, unambiguous intent through concise copy rather than redundant icon badges.

**Why this priority**:
Embedded icons inside buttons (e.g. `+` in "Register Service", checkmarks in "Save Rate Changes") create visual clutter and inconsistent alignment across different modal actions.

**Independent Test**:
Inspect all modal action buttons across all scoped components. Verify that neither the Cancel button nor the primary confirmation/submit button renders an icon alongside the label text.

**Acceptance Scenarios**:
1. **Given** the modal footer action buttons, **When** inspected, **Then** neither the Cancel button nor the primary action button shall render an icon alongside the label text.
2. **Given** standard submission buttons (e.g., "Register Service", "Save Rate Changes", "Save Changes", "Add Employee", "Adjust Stock", "Confirm"), **When** idle, **Then** only the clean text label is displayed.
3. **Given** a button in submitting state, **When** an active progress indicator (spinner) is shown, **Then** the loading spinner is permissible solely during active async processing.

---

### User Story 4 - Standardized Visual Hierarchy & Positional Consistency (Priority: P2)

As a keyboard and mouse user completing high-frequency tasks,
I want the Cancel button consistently positioned on the left and the Primary confirmation button on the right with distinctive styling,
So that my muscle memory is reinforced and I never mistake cancellation for confirmation.

**Why this priority**:
Consistent button placement prevents accidental destructive actions or unintended submissions across disparate modules.

**Independent Test**:
Trigger each modal in sequence across `/admin/rates`, `/admin/inventory`, `/admin/users`, `/admin/pos`, and `/staff/clock`. Verify that in all modals, Cancel is on the left with secondary border styling and Submit is on the right with primary accent fill.

**Acceptance Scenarios**:
1. **Given** any modal with dual actions, **When** rendered, **Then** the Cancel button is positioned on the left and the Primary action button is positioned on the right.
2. **Given** the Cancel button, **When** styled, **Then** it uses secondary background (`bg-bg-surface` or `bg-bg-base`), border (`border-border`), and text color (`text-text-secondary` or `text-text-primary`).
3. **Given** the Primary action button, **When** styled, **Then** it uses primary brand accent fill (`bg-primary hover:bg-primary-hover text-text-light font-bold`).

---

## Edge Cases

- **Single Action Modals**: Modals with only a single action (e.g., `ThermalReceiptModal` Close button, `ActiveShiftGuardModal` Dismiss button, `UnauthorizedRoleModal` Return button): the single action button expands to full 100% width (`w-full`) with comfortable touch height, or dual actions (e.g. Print + Close) expand equally (50/50).
- **Submitting / Loading State**: When `isSubmitting` is true, button dimensions MUST NOT jump or resize when text changes to "Saving..." or a small loading spinner is displayed.
- **Narrow Mobile Viewports (<360px)**: The 50/50 split with gap-3 must maintain minimum accessible text legibility without text clipping.
- **Form Validation Errors**: Error alerts or validation banners within the modal body must not affect the footer button widths or positioning.
- **Preserved Backdrop & Escape Dismissal**: The standardization introduced in SIAA-114 (no backdrop click dismissal, working Escape key) MUST remain completely intact and unaffected.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST remove all decorative header icon badges, circular icon containers, and leading glyphs from all scoped modal headers across Admin pages and cashier views.
- **FR-002**: System MUST remove all embedded icons (such as `<Plus>`, `<Wrench>`, `<Save>`, `<Check>`, `<SlidersHorizontal>`, `<UserPlus>`, etc.) from modal action buttons (both Cancel and Primary buttons).
- **FR-003**: System MUST expand footer action buttons to equal full width (50/50 split) across the modal footer container using `grid grid-cols-2 gap-3` or equivalent flex layout (`flex w-full gap-3 [&>button]:flex-1`).
- **FR-004**: System MUST maintain strict positional order: Cancel on the left, Primary action on the right.
- **FR-005**: System MUST ensure buttons maintain minimum 40px height (`py-2.5` / `h-10` or `h-11`) for ergonomic touch targets.
- **FR-006**: System MUST update the following scoped modals across the application:
  - **Admin Rates & Labor (`/admin/rates`)**:
    - `NewServiceModal` (`components/admin/rates/new-service-modal.tsx`)
    - `EditServiceModal` (`components/admin/rates/edit-service-modal.tsx`)
  - **Admin Inventory & Stockroom (`/admin/inventory`)**:
    - `ProductRegistrationModal` (`components/admin/inventory/product-registration-modal.tsx`)
    - `ProductEditModal` (`components/admin/inventory/product-edit-modal.tsx`)
    - `StockAdjustmentModal` (`components/admin/inventory/stock-adjustment-modal.tsx`)
  - **Admin Staff & Access Control (`/admin/users`)**:
    - `AddStaffModal` (`components/admin/users/add-staff-modal.tsx`)
    - `EditStaffModal` (`components/admin/users/edit-staff-modal.tsx`)
    - `ResetCredentialsModal` (`components/admin/users/reset-credentials-modal.tsx`)
    - `AdminSwitchModal` (`components/staff/admin-switch-modal.tsx`)
  - **Admin Cashier & POS Registers (`/admin/pos`, `/staff/pos`)**:
    - `CashTenderModal` (`components/pos/cash-tender-modal.tsx`)
    - `CustomerIntakeModal` (`components/pos/customer-intake-modal.tsx`)
    - `ManagerOverrideModal` (`components/pos/manager-override-modal.tsx` and `components/staff/pos/manager-override-modal.tsx`)
    - `ScannerPairingModal` (`components/pos/scanner-pairing-modal.tsx`)
    - `ManualSkuModal` (`components/pos/scanner/manual-sku-modal.tsx`)
  - **Kiosk & POS System Modals**:
    - `ActiveShiftGuardModal` (`components/pos/active-shift-guard-modal.tsx`)
    - `ThermalReceiptModal` (`components/pos/thermal-receipt-modal.tsx`)
    - `UnauthorizedRoleModal` (`components/pos/unauthorized-role-modal.tsx`)
    - `TerminalEnrollmentModal` (`components/staff/clock/terminal-enrollment-modal.tsx`)
    - `StaffPinModal` (`components/staff/clock/staff-pin-modal.tsx`)
- **FR-007**: System MUST strictly adhere to SWIFT Semantic Design Tokens (`app/globals.css` and `lib/tokens.ts`) with zero hardcoded colors.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of scoped modal components have header icon badges completely removed, presenting clean title and subtitle typography.
- **SC-002**: 100% of scoped modal components feature equal-width (50/50) expanded action buttons in their action footers.
- **SC-003**: 100% of scoped modal action buttons are text-only with zero embedded icons.
- **SC-004**: 100% of modal buttons maintain minimum 40px touch targets satisfying WCAG 2.1 AA Target Size (Level AA) requirements.
- **SC-005**: 0 regressions in modal dismissal (Escape key remains operational, backdrop click remains inert).
- **SC-006**: 100% pass rate across TypeScript typechecks (`tsc --noEmit`) and automated tests.

---

## Assumptions

- Single-action modals (such as `ActiveShiftGuardModal`, `UnauthorizedRoleModal`) will expand their single action button to full width (`w-full`) for balanced layout.
- Loading/submitting spinners (e.g. `<div className="w-3.5 h-3.5 border-2 ... animate-spin" />`) are functional progress indicators rather than decorative icons and are retained during active async processing.
- Close 'X' icons in headers remain removed as previously established in SIAA-114.
