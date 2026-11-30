# Implementation Plan: Simplify System Terminologies into Beginner-Friendly Language

**Branch**: `feat/SIAA-117-simplify-system-terminologies` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

## Summary

Transform all user-facing terminology across Staff Portal navigation, role-dedicated manuals (Cashier, Mechanic, Inventory, Admin), search inputs, badges, and feedback messages into plain, beginner-friendly language. Pair industry-standard terms (SKU, Work Orders, Safe Drops) with clear conversational equivalents, expand search tag indices to support both beginner and technical queries, and ensure zero regressions across navigation and manual test suites.

## Technical Context

- **Language/Version**: TypeScript 5, Node.js 22 LTS
- **Framework**: Next.js 15 (App Router), React 19
- **Styling**: Tailwind CSS v4, Semantic CSS design tokens (`app/globals.css`, `lib/tokens.ts`)
- **Testing**: Node.js native test runner (`node:test`, `node:assert`)
- **Scope**:
  - `lib/staff/navigation.ts`
  - `lib/manual/manual-data.ts`
  - `components/manual/manual-header.tsx`
  - `components/manual/procedure-card.tsx`
  - `components/manual/faq-accordion.tsx`
  - `lib/manual/__tests__/manual-routing-search.test.ts`

## Constitution Check

- [x] **I. Semantic Design Tokens & Zero Hardcoded Colors**: All badges, subtitle text, cards, and navigation chips strictly consume semantic CSS variables (`var(--color-surface)`, `var(--color-primary)`, `var(--color-text-muted)`, etc.).
- [x] **II. Single Source of Truth & Specification Fidelity**: Terminology mirrors `mockup/` and Jira ticket SIAA-117 specifications.
- [x] **III. Type-Safe Data Architecture**: Navigation and manual data contracts remain 100% type-safe without `any` types.
- [x] **IV. Test-First Quality & Contract Verification**: All manual tests updated and verified with `npm test`.
- [x] **V. Server-First & Accessibility**: Semantic HTML, ARIA compliance, and high contrast.

## Project Structure

```text
specs/117-simplify-system-terminologies/
├── spec.md                      # Feature requirements and user stories
├── research.md                  # Terminology matrix & design decisions
├── data-model.md                # Domain contracts and state mappings
├── quickstart.md                # Verification and QA test cases
├── contracts/
│   └── terminology.contract.ts  # Terminology dictionary and search tags
├── checklists/
│   └── requirements.md          # Quality gate checklist
├── plan.md                      # This implementation plan
└── tasks.md                     # Actionable tasks ordered by dependency
```

## Component Architecture & Affected Files

1. **`lib/staff/navigation.ts`**:
   - `STAFF_NAV_ITEMS`: Update labels to "Cash Register (Checkout)", "Repair Jobs (Work Orders)", "Find Parts & Shelf Location", "Check What Fits (Compatibility)", "Quick Price Checker", "Daily Register History & Past Receipts", "Time Clock (Clock In / Out)", "Step-by-Step Guides (How-To)".
   - `getStaffViewTitle`: Default to "Cash Register (Checkout)" for root and `/staff/pos`.
   - `ROLE_ROUTE_CONFIG`: Update notification messages to reflect beginner-friendly destinations.

2. **`lib/manual/manual-data.ts`**:
   - `MANUAL_CASHIER`: Update onboarding tasks, procedures, cheat sheets, and FAQs:
     - "Starting Drawer Money (Change Fund)" for float.
     - "End-of-Day Cash Drawer Count" for drawer balancing.
     - "Cash Difference (Extra Money or Missing Money)" for discrepancy.
     - "Safe Drop (Transfer excess cash to store safe)" for cash drop.
     - "Remove Item / Cancel Entire Sale" for void.
     - "Receipt Paper Roll" for thermal paper.
     - Dual-keyword search tags for all cashier procedures.
   - `MANUAL_MECHANIC`: Update procedures and tags:
     - "Repair Jobs (Work Orders)" for work orders.
     - "Mechanic Workstation / Repair Area" for service bay.
     - "Service Fee (Labor Cost)" for labor rate.
     - "Parts Used for this Repair" for parts allocation.
   - `MANUAL_INVENTORY`: Update procedures and tags:
     - "Part Number / Item Code (SKU)" for SKU.
     - "Shelf & Box Location" for bin location.
     - "Low Stock Warning Level (When to Reorder)" for par level / reorder threshold.
     - "Correct Stock Count / Report Damaged Item" for write-off / adjustment.
   - `MANUAL_ADMIN`: Update procedures and tags:
     - "All-in-One Manager Manual" for master manual.
     - "Activity History (Who Did What & When)" for audit trail.
     - "Staff Roles & Access Permissions" for RBAC.

3. **`components/manual/manual-header.tsx`**:
   - Update placeholder: `"Search guides (e.g. change money, repair job, barcode, shelf location)..."`.

4. **`components/manual/procedure-card.tsx` & `faq-accordion.tsx`**:
   - Review and ensure plain-language rendering and token compatibility.

5. **`lib/manual/__tests__/manual-routing-search.test.ts`**:
   - Update tests to assert new terminology and dual-keyword search capabilities.
   - Align role routing tests to `/staff/manual?role=cashier`, etc.
