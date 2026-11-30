# Research & Architecture Decisions: Simplify System Terminologies

**Feature**: `117-simplify-system-terminologies`
**Jira Ticket**: `SIAA-117`
**Date**: 2026-11-30

## 1. Context & Problem Space

The SWIFT platform operates in independent motorcycle repair shops and retail parts dealerships. Users range from experienced store managers to first-day apprentice mechanics, high-school graduate cashiers, and non-technical shop owners.

Previous terminology inherited software engineering concepts ("Fast-Lane POS", "Audit Trail", "SOP", "RBAC") and accounting/logistics jargon ("Float", "Discrepancy Reconciliation", "SKU", "Bin Location", "Par Level", "Service Bay", "Labor Rate").

Field observations and onboarding friction reports identified that:
1. New cashiers were intimidated by the term "Cash Float", unsure if it referred to floating checks or counterfeit money.
2. The term "Discrepancy Reconciliation" created fear of audits and accusations, whereas "End-of-Day Cash Drawer Count" and "Cash Difference (Extra or Missing Money)" clearly describes a routine accounting balance.
3. Apprentices did not know what "Fitment" or "SKU" meant, needing clear cues like "Check What Fits" and "Part Number / Item Code (SKU)".
4. Mechanics were confused by competing acronyms ("RO", "WO", "Service Bay", "Labor Rate").

## 2. Terminology Mapping & Dual-Labeling Strategy

To balance beginner clarity with industry conventions (especially when dealing with parts manufacturers, accountants, or veteran mechanics):

| Scope | Legacy / Technical Term | Beginner-Friendly Translation | Dual-Labeling / Parenthetical Strategy |
| :--- | :--- | :--- | :--- |
| **Navigation** | Fast-Lane POS | Cash Register (Checkout) | Primary label with checkout action |
| **Navigation** | Work Order Queue | Repair Jobs (Work Orders) | Plain term first, standard term in parens |
| **Navigation** | Stock & Shelf Finder | Find Parts & Shelf Location | Direct action verb + physical object |
| **Navigation** | Model Fitment Search | Check What Fits (Compatibility) | Conversational action + technical clarification |
| **Navigation** | Item Code Price Check | Quick Price Checker | Direct action |
| **Navigation** | Purchase History | Daily Register History & Past Receipts | Explains both shift logs & past receipt reprints |
| **Navigation** | Punch Clock | Time Clock (Clock In / Out) | Familiar employee timeclock phrase |
| **Navigation** | User Manual | Step-by-Step Guides (How-To) | Welcoming educational phrasing |
| **Cashier** | Starting Cash Float | Starting Drawer Money (Change Fund) | Clear purpose: money to make change |
| **Cashier** | Drawer Reconciliation | End-of-Day Cash Drawer Count | Plain action |
| **Cashier** | Over / Short Discrepancy | Cash Difference (Extra or Missing) | Transparent outcome |
| **Cashier** | Cash Drop / Skim | Safe Drop (Move Cash to Store Safe) | Eliminates ambiguous "skim" |
| **Cashier** | Void Line / Sale | Remove Item / Cancel Entire Sale | Direct user actions |
| **Cashier** | Thermal Paper Roll | Receipt Paper Roll | Everyday supply term |
| **Inventory** | SKU | Part Number / Item Code (SKU) | Everyday term first, acronym in parens |
| **Inventory** | Bin Location | Shelf & Box Location | Physical warehouse landmarks |
| **Inventory** | Par Level / Reorder Point | Low Stock Warning Level (When to Reorder) | Clear threshold trigger |
| **Inventory** | Stock Write-off / Adjust | Correct Stock Count / Report Damaged | Action-oriented |
| **Mechanic** | Work Order / RO / WO | Repair Job (Work Order) | Standardized single term |
| **Mechanic** | Service Bay | Mechanic Workstation / Repair Area | Physical area |
| **Mechanic** | Labor Rate | Service Fee (Labor Cost) | Clear customer-facing pricing |
| **Mechanic** | Parts Allocation | Parts Used for this Repair | Simple past-participle assignment |
| **Admin** | Audit Trail / Log | Activity History (Who Did What & When) | Transparent accountability |
| **Admin** | RBAC | Staff Roles & Access Permissions | Familiar access management |
| **Admin** | Master Manual | All-in-One Manager Manual | Complete overview |

## 3. Search Indexing & Dual-Keyword Discovery

A critical constraint is searchability. When users search the manual:
- Beginners type: `"change money"`, `"missing cash"`, `"receipt paper"`, `"shelf location"`, `"fix bike"`, `"cancel sale"`.
- Experienced staff or managers type: `"float"`, `"discrepancy"`, `"thermal"`, `"bin"`, `"work order"`, `"void"`.

Therefore, each manual procedure in `lib/manual/manual-data.ts` MUST include both sets in its `tags` array and description copy.
Example for Drawer Balancing:
```typescript
tags: [
  "drawer count", "balancing", "cash difference", "missing cash", "extra money",
  "float", "reconciliation", "discrepancy", "register close", "shift end"
]
```

## 4. UI Architecture & Design Token Compliance

All changes affect:
1. `lib/staff/navigation.ts` (`STAFF_NAV_ITEMS`, `ROLE_ROUTE_CONFIG`, `getStaffViewTitle`).
2. `lib/manual/manual-data.ts` (`MANUAL_CASHIER`, `MANUAL_MECHANIC`, `MANUAL_INVENTORY`, `MANUAL_ADMIN`).
3. `components/manual/manual-header.tsx` (Search placeholder text).
4. `components/manual/procedure-card.tsx` & `faq-accordion.tsx` (Token-safe badge and tag chips).
5. `lib/manual/__tests__/` (Unit and regression test suite).

No new CSS classes or hardcoded color values are permitted. All styling consumes:
- `var(--color-surface)`
- `var(--color-primary)`
- `var(--color-text)`
- `var(--color-text-muted)`
- `var(--color-border)`
- `var(--color-status-*)`
