# Data Model & Terminology Domain Contracts

**Feature**: `117-simplify-system-terminologies`
**Jira Ticket**: `SIAA-117`
**Date**: 2026-11-30

## 1. Domain Entities & Type Contracts

This feature operates at the presentation, navigation, and knowledge base layer. No database migrations are required; database columns and RPC procedures maintain their internal identifiers, while user-facing interfaces and manuals project beginner-friendly terms.

### A. Navigation Descriptor (`StaffNavItem`)

```typescript
export interface StaffNavItem {
  id: string;
  label: string;                  // Beginner-friendly display label (e.g., "Cash Register (Checkout)")
  href: string;                   // Path matching route structure
  category: string;               // Menu group header (e.g., "Shop Floor Operations")
  icon: LucideIcon;
  allowedRoles?: DbUserRole[];
  badge?: {
    text: string;                 // Beginner-friendly badge (e.g., "OFF SHIFT", "NEW")
    variant?: "default" | "success" | "warning" | "danger" | "info";
  };
}
```

### B. Terminology Translation Pair

```typescript
export interface TerminologyMapping {
  legacyTerm: string;             // Previous technical/engineering term
  plainTerm: string;              // Beginner-friendly primary term
  dualLabel?: string;             // Combined term with acronym (e.g., "Part Number / Item Code (SKU)")
  definition: string;             // First-day employee explanation
  context: "navigation" | "cashier" | "inventory" | "mechanic" | "admin";
  searchKeywords: string[];       // Combined beginner + expert search queries
}
```

### C. Manual Procedure Structure

```typescript
export interface ManualProcedure {
  id: string;                     // Stable procedure identifier (e.g., "cashier-drawer")
  title: string;                  // Plain-language procedure title
  routePath?: string;             // Linked application route
  routeLabel?: string;            // Action button label (e.g., "Open Cash Register")
  summary: string;                // Plain explanation of what this procedure does and why
  steps: ManualStep[];            // Ordered, step-by-step instructions with action verbs
  alerts?: ManualAlert[];         // Tips, warnings, or caution notes
  tags: string[];                 // Dual-keyword search tags
}
```

## 2. State Machine & Routing Invariants

- Navigation items must maintain backward-compatible `id` and `href` properties so existing routing and role guards continue functioning without regression.
- `getStaffViewTitle` must map:
  - `/staff` ➔ `"Cash Register (Checkout)"`
  - `/staff/pos` ➔ `"Cash Register (Checkout)"`
  - Matching `STAFF_NAV_ITEMS` routes ➔ Corresponding `item.label`
- Search queries in the user manual must normalize input (`trim().toLowerCase()`) and match across:
  - `title`
  - `summary`
  - `tags` (beginner + technical)
  - `steps[].instruction` & `steps[].detail`
  - `alerts[].message` & `alerts[].title`
