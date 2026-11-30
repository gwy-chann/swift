# Technical Implementation Plan: SIAA-115 Dedicated User Manuals

**Feature**: SIAA-115 Dedicated Role-Specific User Manuals & Master Admin Manual  
**Branch**: `feat/SIAA-115-role-dedicated-user-manuals`  

---

## 1. System Architecture & Component Mapping

```mermaid
flowchart TD
    subgraph Routes
        R0["/manual (Gateway)"] --> R1["/manual/cashier"]
        R0 --> R2["/manual/mechanic"]
        R0 --> R3["/manual/inventory"]
        R0 --> R4["/admin/manual"]
    end

    subgraph Data & Contracts
        C["manual.contract.ts\n(Types, search, routing logic)"]
        D["lib/manual/manual-data.ts\n(Structured role content, steps, FAQs, tips)"]
    end

    subgraph UI Components
        MH["components/manual/manual-header.tsx"]
        PC["components/manual/procedure-card.tsx"]
        OC["components/manual/onboarding-checklist.tsx"]
        FA["components/manual/faq-accordion.tsx"]
        CS["components/manual/printable-cheat-sheet.tsx"]
        AM["components/manual/admin-master-view.tsx"]
        RV["components/manual/role-manual-view.tsx"]
    end

    R1 --> RV
    R2 --> RV
    R3 --> RV
    R4 --> AM
    RV --> MH & PC & OC & FA & CS
    AM --> RV
    D --> RV & AM
    C --> D
```

---

## 2. File Modification & Creation Inventory

| File Path | Purpose |
| :--- | :--- |
| `specs/115-role-dedicated-user-manuals/*` | 8 SpecKit canonical artifacts |
| `lib/manual/types.ts` & `lib/manual/contracts.ts` | Reusable contract and domain types |
| `lib/manual/manual-data.ts` | Comprehensive structured data for Cashier, Mechanic, Inventory, and Admin |
| `lib/manual/__tests__/manual-routing-search.test.ts` | Unit tests for routing and keyword search |
| `components/manual/manual-header.tsx` | Role header, mission, live search input, print trigger |
| `components/manual/procedure-card.tsx` | Numbered 1-2-3 card with action verbs, route jump link, alerts |
| `components/manual/onboarding-checklist.tsx` | Interactive 5-min quickstart checklist |
| `components/manual/faq-accordion.tsx` | Expandable role FAQs |
| `components/manual/printable-cheat-sheet.tsx` | Print-only laminated summary card |
| `components/manual/role-manual-view.tsx` | Assembled view for dedicated role manual |
| `components/manual/admin-master-view.tsx` | Admin hub with tabs for all staff manuals + admin governance |
| `app/(manual)/manual/layout.tsx` | Standalone manual layout with back link & theme toggle |
| `app/(manual)/manual/page.tsx` | Role-based router gateway & fallback role selector |
| `app/(manual)/manual/cashier/page.tsx` | Cashier manual page |
| `app/(manual)/manual/mechanic/page.tsx` | Mechanic manual page |
| `app/(manual)/manual/inventory/page.tsx` | Inventory manual page |
| `app/admin/manual/page.tsx` | Admin master manual page |
| `components/admin/admin-topbar.tsx` | Add Help / Manual question mark icon link to `/admin/manual` |
| `components/admin/admin-sidebar.tsx` & `lib/admin/navigation.ts` | Add "User Manual" nav item to Admin menu |
| `components/staff/staff-topbar.tsx` | Add Help / Manual question mark icon link to `/manual` |
| `components/staff/staff-sidebar.tsx` & `lib/staff/navigation.ts` | Add "User Manual" nav item to Staff menu |

---

## 3. Test & Verification Plan

1. **Unit & Contract Tests** (`lib/manual/__tests__/manual-routing-search.test.ts`):
   - Verify `resolveManualRouteForRole`:
     - `admin` -> `/admin/manual`
     - `cashier` -> `/manual/cashier`
     - `mechanic` -> `/manual/mechanic`
     - `inventory_clerk` -> `/manual/inventory`
     - unauthenticated/unknown -> `/manual`
   - Verify `searchManualProcedures`:
     - Filters by title, summary, step text, and tags.
     - Case-insensitive, empty query returns full list.
   - Verify `searchManualFaqs`:
     - Filters by question and answer keywords.
2. **Type Safety & Build Checks**:
   - `npx tsc --noEmit`
   - `npm test`
   - `npm run lint`

---

## 4. Atomic Commit Units

- **Unit 1: Specification & Design artifacts** (`docs(specs): [SIAA-115] Bootstrap SpecKit artifacts for dedicated user manuals`)
- **Unit 2: Domain Models, Contracts & Tests** (`feat(manual): [SIAA-115] Define manual domain models, contracts, comprehensive role data, and unit tests`)
- **Unit 3: Reusable Manual Components** (`feat(manual): [SIAA-115] Implement role manual view, procedure cards, onboarding checklist, and cheat-sheet components`)
- **Unit 4: Pages, Gateway Routing & Admin Hub** (`feat(manual): [SIAA-115] Implement dedicated manual routes, gateway redirection, and admin master hub`)
- **Unit 5: Navigation & Header Wiring** (`feat(manual): [SIAA-115] Wire help icons and manual navigation items in admin and staff shells`)
- **Unit 6: Verification & Task Sync** (`docs(specs): [SIAA-115] Complete manual tasks and sync SpecKit checklist`)
