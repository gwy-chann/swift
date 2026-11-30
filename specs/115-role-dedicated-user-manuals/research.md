# Technical Research & Architecture Decisions: SIAA-115 Dedicated User Manuals

**Feature**: SIAA-115 Dedicated Role-Specific User Manuals & Master Admin Manual  
**Status**: Approved  

---

## 1. Routing & Layout Architecture

### Route Hierarchy
```text
app/
├── (manual)/
│   └── manual/
│       ├── layout.tsx             // Shared standalone manual shell with breadcrumb & theme toggle
│       ├── page.tsx               // Intelligent role-based router gateway
│       ├── cashier/
│       │   └── page.tsx           // Dedicated Cashier Manual & Cheat-Sheet
│       ├── mechanic/
│       │   └── page.tsx           // Dedicated Mechanic / Technician Manual & Cheat-Sheet
│       └── inventory/
│           └── page.tsx           // Dedicated Inventory Clerk Manual & Cheat-Sheet
└── admin/
    └── manual/
        └── page.tsx               // Store Administrator Master Manual Hub with embedded tabs
```

### Route Guard Integration (`lib/auth/session-guards.ts`)
- `/manual` and `/manual/*` paths must be accessible to authenticated staff and administrators.
- In `classifyRoute`, `/manual` and `/manual/*` are classified as accessible authenticated routes. If an unauthenticated user visits `/manual`, they can either see the general role directory or be redirected to login.
- `/admin/manual` sits under `ADMIN_PORTAL` and requires `session.role === "admin"`.

### Intelligent Redirection Gateway (`/manual/page.tsx`)
1. Reads `swift-session-role` and `swift-session-staff-role` from cookies server-side.
2. If role is `admin`, redirects to `/admin/manual`.
3. If staff role is `cashier`, redirects to `/manual/cashier`.
4. If staff role is `mechanic`, redirects to `/manual/mechanic`.
5. If staff role is `inventory_clerk`, redirects to `/manual/inventory`.
6. Client-side fallback: Also queries `usePunchStore().currentStaffRole` if cookies are not set, providing instant client redirection, or renders a role directory picker.

---

## 2. Component Design & Reusability

To maintain code hygiene and avoid duplication between `/manual/*` and the admin master `/admin/manual`:
1. **Domain Data Structure**: Centralize all manual content, procedures, steps, tips, and FAQs in a structured, typed data module: `lib/manual/manual-data.ts`.
2. **Reusable UI Components** (`components/manual/`):
   - `ManualHeader`: Role title, icon, summary, search input, and Print Cheat-Sheet trigger.
   - `ProcedureCard`: Numbered steps (1-2-3), target URL button/badge, alert boxes (`TIP`, `IMPORTANT`, `CAUTION`).
   - `OnboardingChecklist`: Interactive Day-1 checklist for immediate role orientation.
   - `FaqAccordion`: Expandable question-and-answer accordions for common shop floor scenarios.
   - `PrintableCheatSheet`: Formatted printable view using `@media print` utilities.
3. **Master Admin View** (`components/manual/admin-master-view.tsx`):
   - Tabbed container allowing the administrator to switch between:
     - `admin`: General Store Governance & Management procedures.
     - `cashier`: Cashier Manual view.
     - `mechanic`: Mechanic Manual view.
     - `inventory`: Inventory Clerk Manual view.
     - `all`: Unified search view across all manual topics.

---

## 3. Tailwind CSS v4 & Print Styling Constraints

1. **Print Styles**:
   - Navigation sidebars, topbars, search bars, tab switchers, and print buttons use `print:hidden`.
   - The cheat sheet section or formatted manual content uses `print:block` and avoids page breaks inside cards (`break-inside-avoid`).
   - Black/high-contrast text colors in print mode for crisp readability on thermal or laser paper.
2. **Tokens**:
   - Zero hardcoded colors (`#fff`, `#000`, etc.).
   - Backgrounds: `bg-bg-base`, `bg-bg-surface`, `bg-bg-card`, `bg-bg-muted`.
   - Text: `text-text-primary`, `text-text-secondary`, `text-text-muted`.
   - Borders: `border-border`, `border-border-subtle`.
   - Status & Alerts:
     - TIP: `bg-info-light text-info border-info/30`
     - IMPORTANT: `bg-accent-light text-accent border-accent/30`
     - CAUTION: `bg-danger-light text-danger border-danger/30`
