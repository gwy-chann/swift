# Feature Specification: SIAA-115 Dedicated Role-Specific User Manuals & Master Admin Manual

**Feature Branch**: `feat/SIAA-115-role-dedicated-user-manuals`  
**Created**: 2026-11-30  
**Status**: Ready for Implementation  
**Jira Issue**: [SIAA-115](https://the-three-devsketeers.atlassian.net/browse/SIAA-115)  

---

## 1. Executive Summary & Purpose

SWIFT serves distinct operational departments within a motorcycle parts retail and repair facility. To prevent information overload and ensure every employee immediately understands their duties, the User Manual system must NOT be a generic wall of text. Instead, this feature establishes a **Role-Dedicated User Manual System** providing:
1. **Dedicated Staff Manuals** for Cashiers (`/manual/cashier`), Mechanics (`/manual/mechanic`), and Inventory Clerks (`/manual/inventory`) containing exclusively the tools, procedures, and guidance relevant to their roles.
2. **Master Administrator Manual Hub** (`/admin/manual`) containing general governance (staff accounts, attendance, labor pricing rates, audit logs, financials) PLUS embedded access to all 3 operational staff manuals for supervisory training and procedure auditing.
3. **Role-Based Automatic Redirection** (`/manual` gateway) that inspects the active session or staff profile and directs the user to their corresponding manual view.
4. **Live Scoped Search & Quick Filter** enabling staff to rapidly find specific procedures within their manual, while administrators can search across all manuals simultaneously.
5. **Printable Role Cheat-Sheets** (`@media print` clean formatting) providing concise, laminated-ready operational reference guides for checkout counters, repair bays, and stockroom desks.
6. **People-First Clarity**: Plain-language step-by-step procedures (1-2-3), Day-1 Onboarding Checklists, FAQ accordions, and standardized visual alert badges (`[TIP]`, `[IMPORTANT]`, `[CAUTION]`).

---

## 2. User Stories (Mike Cohn Format)

### User Story 1 - Dedicated Cashier User Manual (Priority: P1)
**As a** Cashier at the front sales counter,  
**I want to** access a dedicated manual that exclusively details counter POS checkout, receipt printing, price checks, and shift punch-in procedures,  
**So that** I can rapidly execute daily sales workflows without distraction from mechanic repair queues or backend inventory management.

#### Acceptance Scenarios (Gherkin):
```gherkin
Scenario: Cashier Accesses Dedicated Cashier Manual
  Given an authenticated user with the "Cashier" role
  When they navigate to "/manual" or click the "User Manual" link in the topbar or sidebar
  Then they are directed directly to "/manual/cashier"
  And the content focuses strictly on POS register checkout, punch clock, fast price checks, receipt reprinting, and cash drawer balancing
  And irrelevant mechanic work order tools and admin management modules are omitted
  And the manual includes a "Print Cashier Cheat-Sheet" button that formats a clean 1-page counter reference.
```

---

### User Story 2 - Dedicated Mechanic & Technician Manual (Priority: P1)
**As a** Workshop Mechanic / Technician,  
**I want to** access a dedicated manual focused on motorcycle work orders, MotoMatcher compatibility verification, and workshop stock searches,  
**So that** I can diagnose vehicles, log installed replacement parts, and fulfill repair jobs according to standardized shop procedures.

#### Acceptance Scenarios (Gherkin):
```gherkin
Scenario: Mechanic Accesses Dedicated Mechanic Manual
  Given an authenticated user with the "Mechanic" role
  When they navigate to "/manual" or click the "User Manual" link
  Then they are directed directly to "/manual/mechanic"
  And the content focuses strictly on workshop work order lifecycles, punch clock, MotoMatcher fitment verification, and bay stock searches
  And irrelevant cashier drawer reconciliation or store accounting sections are omitted
  And the manual includes a "Print Mechanic Cheat-Sheet" button for workbench reference.
```

---

### User Story 3 - Dedicated Inventory Clerk Manual (Priority: P1)
**As an** Inventory Clerk in the stockroom,  
**I want to** access a dedicated manual detailing stock receiving, catalog SKU entry, barcode verification, low-stock threshold monitoring, and physical inventory audits,  
**So that** I can maintain stock accuracy and prevent shrinkage without seeing front-counter cash register workflows.

#### Acceptance Scenarios (Gherkin):
```gherkin
Scenario: Inventory Clerk Accesses Dedicated Inventory Manual
  Given an authenticated user with the "Inventory Clerk" role
  When they navigate to "/manual" or click the "User Manual" link
  Then they are directed directly to "/manual/inventory"
  And the content focuses strictly on receiving inbound supplier shipments, parts catalog entries, shelf/bin tagging, reorder threshold alerts, and cyclical count audits
  And irrelevant cashier payment processing or mechanic diagnostic tools are omitted
  And the manual includes a "Print Stockroom Cheat-Sheet" button for stockroom clipboards.
```

---

### User Story 4 - Store Administrator Master Manual & Training Directory (Priority: P1)
**As a** Store Administrator,  
**I want to** access a Master Manual covering administrative governance (staff RBAC, attendance logs, labor rates, audit logs, financial reports) and have embedded access to all 3 staff manuals,  
**So that** I can administer store operations, train new personnel across any role, and audit operational procedures.

#### Acceptance Scenarios (Gherkin):
```gherkin
Scenario: Administrator Accesses Master Manual with Full Staff Directory
  Given an authenticated user with the "Admin" role
  When they navigate to "/manual" or "/admin/manual"
  Then they see the Master Admin Manual Hub with tabbed navigation: [Admin Governance | Cashier Manual | Mechanic Manual | Inventory Clerk Manual | All Unified]
  And they can search across all manuals simultaneously using the live search bar
  And clicking any staff role tab renders that role's full operational manual inline without leaving the admin portal.
```

---

### User Story 5 - Role-Specific Printable Cheat-Sheets (Priority: P2)
**As a** shop worker or manager viewing any manual,  
**I want to** click a "Print Role Cheat-Sheet" button to print a clean, high-contrast, laminated-friendly quick-reference guide,  
**So that** laminated cards can be physically stationed at registers, mechanic bays, and stockroom shelves.

#### Acceptance Scenarios (Gherkin):
```gherkin
Scenario: Role-Specific Printable Cheat-Sheets
  Given a user is viewing any role-dedicated manual (Cashier, Mechanic, Inventory, or Admin)
  When they click "Print Cheat-Sheet" or trigger browser print
  Then a clean, formatted printable document is generated matching that role's daily operations
  And navigation sidebars, topbars, search inputs, and decorative interactive buttons are hidden in `@media print`.
```

---

## 3. Structural & Content Invariants

1. **Zero Hardcoded Colors**: All layouts, text, cards, and badges must use SWIFT Design Tokens (`lib/tokens.ts`, `app/globals.css`).
2. **Visual Alert Badges**: Every section must systematically implement standardized alerts:
   - `[TIP]`: Helpful operational advice (e.g., Cashier barcode scanner focal distance).
   - `[IMPORTANT]`: Mandatory shop policies (e.g., Double-counting cash, logging damaged parts).
   - `[CAUTION]`: Risk prevention (e.g., Do not mark work order complete before logging parts).
3. **Numbered Sequential Steps**: Every procedure must provide numbered steps (1-2-3) using action verbs (Click, Scan, Enter, Select, Review, Print).
4. **Day-1 Onboarding Checklist**: Every manual provides an interactive or printable 5-minute quickstart onboarding guide.
5. **Role FAQs**: Every role features 3-5 real shop operational FAQs answering common troubleshooting questions.
6. **Accessibility**: Full WCAG 2.1 AA keyboard navigable tabs, accordions, and search controls.
