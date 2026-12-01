# Feature Specification: Standard Hourly Labor Rate Benchmark Integration (POS Custom Labor Billing & Service Rate Suggestions)

**Feature Branch**: `feat/SIAA-126-hourly-labor-benchmark-integration`
**Jira Ticket**: `SIAA-126` (Parent Epic: `SIAA-7`)
**Created**: 2026-12-01
**Status**: In Progress

---

## 1. Problem Statement & Motivation

Currently, the **Standard Hourly Labor Rate Benchmark & Dynamic Bay Estimator** on `/admin/rates` persists `hourly_labor_rate` to `pricing_rules` (default `₱450.00/hr`) and previews pro-rated quotes locally, but nothing in POS (`/staff/pos`) or the Flat-Rate Labor Schedule Matrix modals consumes that rate. As a result:

1. Cashiers and service advisors have no way to bill unlisted exploratory diagnostics or custom fabrication jobs using the shop's configured hourly benchmark.
2. Workshop admins receive no benchmark pricing guidance when creating or editing flat-rate labor services.

---

## 2. User Stories & Acceptance Criteria

### User Story 1 — POS Custom / Unlisted Diagnostic Labor Billing (Priority: P1)

- **As a** Cashier or Service Desk Advisor on `/staff/pos`
- **I want to** add a Custom / Diagnostic Labor line item to the POS cart by entering a job description, repair bay, and technician bay duration (via quick presets or custom minutes)
- **so that** unlisted exploratory diagnostics and custom fabrication jobs are billed consistently using the shop's configured hourly labor rate benchmark instead of guesswork.

#### Acceptance Criteria

- **Scenario 1: Adding a pro-rated custom labor line item in POS**
  - **Given** the shop's Standard Hourly Labor Rate Benchmark is set to `₱450.00/hr` in `pricing_rules`
  - **and Given** a cashier is on `/staff/pos` viewing the Fast-Lane Catalog
  - **When** the cashier opens **"Add Custom / Diagnostic Labor"**, enters `"Electrical Wiring Trace"`, selects `90 minutes` (`1.5 hrs`), selects a bay (e.g., `Bay 3 / Mechanical Bay`), and confirms
  - **Then** a service line item is added to the POS cart priced at `₱675.00` (computed via `calculateProRatedLaborCharge(90, 450)`), displaying the job title, duration (`90m`), and applied hourly rate (`@ ₱450.00/hr`) on the cart and checkout receipt without mutating the `labor_services` catalog.

- **Scenario 2: Realtime sync of hourly rate updates to active POS terminals**
  - **Given** an active POS terminal is open on `/staff/pos`
  - **When** an admin updates the Standard Hourly Labor Rate Benchmark on `/admin/rates` from `₱450.00/hr` to `₱500.00/hr`
  - **Then** subsequent Custom / Diagnostic Labor calculations on `/staff/pos` immediately reflect `₱500.00/hr` via `usePricingRulesRealtime` without requiring a full page reload, while already-completed transactions retain their historical billed amount.

- **Scenario 3: Input validation on custom labor billing**
  - **Given** the Custom / Diagnostic Labor modal is open on `/staff/pos`
  - **When** the cashier attempts to submit with an empty job description or a duration `<= 0` or `> 1440` minutes
  - **Then** submission is blocked and a clear inline validation error is displayed.

---

### User Story 2 — Flat-Rate Service Pricing Benchmark Helper (Priority: P2)

- **As a** Workshop Admin creating or editing a flat-rate labor service on `/admin/rates`
- **I want to** see a live suggested fee calculated from the service's estimated duration and the active Standard Hourly Labor Rate Benchmark (with a one-click **Apply** button)
- **so that** flat-rate menu prices stay anchored to the shop's bench-time economics while still allowing manual fixed-price overrides.

#### Acceptance Criteria

- **Scenario 4: Suggested flat-rate fee in NewServiceModal & EditServiceModal**
  - **Given** the active hourly labor benchmark is `₱450.00/hr` and an admin opens `NewServiceModal` or `EditServiceModal` on `/admin/rates`
  - **When** the admin enters an estimated duration of `"45m"` (or `"45 mins"` or `"1.5h"`)
  - **Then** the modal displays a benchmark suggestion banner (`Benchmark suggestion: ₱337.50 (45m @ ₱450.00/hr)`) with an **Apply** button that populates the Flat Rate input without locking manual edits.

- **Scenario 5: Non-parseable duration strings fail gracefully**
  - **Given** an admin types an unparseable or empty duration string (e.g., `"TBD"` or `""`)
  - **When** the modal evaluates the duration
  - **Then** no broken `NaN` or `₱0.00` suggestion is shown and the form remains fully functional.

---

## 3. Functional Requirements

- **FR-001**: Provide a pure duration parser utility `parseDurationToMinutes(duration: string): number | null` in `lib/admin/pricing-utils.ts` supporting `"45m"`, `"45 min"`, `"45 mins"`, `"45 minutes"`, `"1.5h"`, `"1.5 hrs"`, `"1h 30m"`, and plain numeric minute strings.
- **FR-002**: Provide a pure custom labor builder `buildCustomLaborService(input, hourlyRate)` in `lib/pos/custom-labor.ts` that validates inputs with Zod, computes the pro-rated fee via `calculateProRatedLaborCharge`, and returns a valid `LaborService` object with a unique `CUST-LAB-*` code.
- **FR-003**: Hydrate `pricing_rules.hourly_labor_rate` on `/staff/pos` via `getPricingRulesAction()` and subscribe to live updates via `usePricingRulesRealtime`.
- **FR-004**: Add a **"Custom / Diagnostic Labor"** trigger button in `HybridCatalogPane` (visible in `ALL` and `SERVICES` views) and a `CustomLaborModal` component (`components/pos/custom-labor-modal.tsx`) adhering to SWIFT design tokens and clean modal header + equal-width action button conventions (`SIAA-119`).
- **FR-005**: Pass `hourlyRate` from `app/admin/rates/page.tsx` into `NewServiceModal` and `EditServiceModal`, rendering the live benchmark suggestion and one-click **Apply** button.

---

## 4. Non-Functional Requirements

- **Design Tokens**: Strictly use SWIFT CSS tokens (`bg-bg-surface`, `bg-bg-card`, `text-text-primary`, `text-primary`, `border-border`, etc.). Zero hardcoded hex colors.
- **Modal Conventions (`SIAA-119`)**: Clean modal headers without decorative icons and equal-width action buttons (`grid grid-cols-2 gap-3` or `flex-1`).
- **Tailwind CSS v4**: Use canonical v4 utilities only (`outline-hidden`, `shadow-xs`, etc.).
- **Zero Regressions**: Existing POS catalog search, barcode scanning, flat-rate service checkout, work order auto-provisioning, and `/admin/rates` workflows remain intact.
