# Feature Specification: Simplify System Terminologies into Beginner-Friendly Language Across Manuals, Navigation, and Workflows

**Feature Branch**: `feat/SIAA-117-simplify-system-terminologies`
**Jira Issue**: `SIAA-117`
**Created**: 2026-11-30
**Status**: Specified

## User Scenarios & Testing

### User Story 1 - Plain-Language Staff Navigation & View Headers (Priority: P1)

As a newly hired staff member or non-technical motorcycle shop employee (Cashier, Apprentice Mechanic, Inventory Clerk),
I want the main navigation menu, sidebar links, and active view titles to use intuitive, everyday terminology rather than engineering jargon and technical acronyms,
So that I immediately understand where to click to perform my daily tasks without hesitation or anxiety.

**Why this priority**: Navigation is the initial touchpoint for every staff session. Confusing labels like "Fast-Lane POS", "Work Order Queue", and "Stock & Shelf Finder" cause immediate friction on day one.

**Independent Test**: Can be verified by rendering the navigation sidebar and inspecting route titles across different staff roles; all items must display beginner-friendly labels with dual-labeled subtitles where appropriate.

**Acceptance Scenarios**:
1. **Given** any logged-in staff member views the left navigation sidebar or header in the Staff Portal,
   **When** they inspect the navigation items,
   **Then** "Fast-Lane POS" is displayed as "Cash Register (Checkout)",
   **And** "Work Order Queue" is displayed as "Repair Jobs (Work Orders)",
   **And** "Stock & Shelf Finder" is displayed as "Find Parts & Shelf Location",
   **And** "Model Fitment Search" is displayed as "Check What Fits (Compatibility)",
   **And** "Item Code Price Check" is displayed as "Quick Price Checker",
   **And** "Punch Clock" is displayed as "Time Clock (Clock In / Out)",
   **And** "User Manual" is displayed as "Step-by-Step Guides (How-To)".

2. **Given** a staff user navigates to `/staff/pos`,
   **When** the page header resolves the view title,
   **Then** the title displays "Cash Register (Checkout)" instead of "Fast-Lane POS".

3. **Given** a cashier or manager views the purchase history route `/staff/history`,
   **When** they inspect the navigation and page context,
   **Then** it is labeled as "Daily Register History & Past Receipts".

---

### User Story 2 - Beginner-Friendly Cashier Manual & Daily Cash Operations (Priority: P1)

As a newly hired cashier,
I want the Cashier User Manual to explain all financial handling, drawer balancing, and register operations using plain, conversational English with clear real-world definitions,
So that I can start and balance my register drawer, handle receipt rolls, and conduct sales accurately without fearing accounting jargon.

**Why this priority**: Cash handling carries financial liability. Novice cashiers who misunderstand "float", "reconciliation", "over/short", or "cash skim" risk drawer errors or operational paralysis.

**Independent Test**: Can be verified by loading `/manual/cashier` and confirming that all onboarding checklists, procedure cards, step instructions, and FAQs define terms in everyday words (e.g. "Starting Drawer Money (Change Fund)", "End-of-Day Cash Drawer Count", "Safe Drop").

**Acceptance Scenarios**:
1. **Given** a cashier views the Cashier Onboarding Checklist and procedures in `/manual/cashier`,
   **When** reviewing the shift startup steps,
   **Then** "Starting Cash Float" is explicitly explained as "Starting Drawer Money (Change Fund)",
   **And** the procedure clarifies that this is the cash put into the drawer at shift start to make change for customers.

2. **Given** a cashier views the end-of-shift procedures,
   **When** reading drawer balancing instructions,
   **Then** "Drawer Balancing / Reconciliation" is labeled as "End-of-Day Cash Drawer Count",
   **And** "Discrepancy (Over / Short)" is labeled as "Cash Difference (Extra Money or Missing Money)",
   **And** "Cash Drop / Skim" is labeled as "Safe Drop (Transfer excess cash to store safe)".

3. **Given** a cashier is instructed on paper replacement,
   **When** reading the receipt printing procedure or troubleshooting guide,
   **Then** "Thermal Paper Roll" is clearly labeled as "Receipt Paper Roll".

---

### User Story 3 - Everyday Language for Inventory & Parts Catalog Manuals (Priority: P2)

As a warehouse worker, inventory clerk, or apprentice mechanic,
I want parts catalog manuals and shelf locator tools to translate logistics terminology into concrete physical concepts (shelf and box numbers, low stock warning levels, part numbers),
So that I can locate, count, and adjust motorcycle parts accurately without prior logistics certifications.

**Why this priority**: Stock accuracy and fulfillment speed rely on staff finding parts on physical shelves and reporting discrepancies without being confused by terms like "Bin Location", "SKU", and "Par Level".

**Independent Test**: Can be verified by viewing `/manual/inventory` and verifying that all warehouse terms have plain-language equivalents alongside standard industry codes.

**Acceptance Scenarios**:
1. **Given** an inventory clerk reads the Inventory Manual `/manual/inventory`,
   **When** inspecting item identification and storage instructions,
   **Then** "SKU" is clearly accompanied by "Part Number / Item Code (SKU)",
   **And** "Bin Location" is labeled as "Shelf & Box Location".

2. **Given** an inventory clerk reviews replenishment procedures,
   **When** inspecting minimum inventory settings,
   **Then** "Par Level / Reorder Threshold" is presented as "Low Stock Warning Level (When to Reorder)",
   **And** "Stock Write-off / Adjustment" is presented as "Correct Stock Count / Report Damaged Item".

---

### User Story 4 - Mechanic & Workshop Plain-Language Terminology (Priority: P2)

As an apprentice mechanic,
I want the Workshop Manual and repair job cards to use consistent, clear terms for motorcycle repair jobs, shop workstations, and repair parts,
So that I understand repair tickets, shop fees, and parts assigned to a customer's motorcycle without conflicting abbreviations like RO, WO, or Work Order Queue.

**Why this priority**: Mechanics must focus on repairs and safety; conflicting acronyms (RO vs WO vs Queue) cause administrative overhead and errors.

**Independent Test**: Can be verified by viewing `/manual/mechanic` and inspecting repair job lifecycles and parts allocation phrasing.

**Acceptance Scenarios**:
1. **Given** a mechanic reviews the Workshop Manual or repair list,
   **When** reading job instructions,
   **Then** repair tickets are consistently referred to as "Repair Jobs (Work Orders)",
   **And** "Service Bay" is described as "Mechanic Workstation / Repair Area",
   **And** "Labor Rate" is described as "Service Fee (Labor Cost)",
   **And** "Parts Allocation" is described as "Parts Used for this Repair".

---

### User Story 5 - Dual-Keyword Search Across Manuals (Priority: P3)

As a staff member or store manager searching the manual,
I want to search using either beginner terms (e.g. "change money", "missing cash", "receipt paper", "broken part") or technical keywords (e.g. "float", "discrepancy", "thermal", "sku", "reconciliation"),
So that both first-day novices and experienced store managers immediately find the exact guide they need.

**Why this priority**: Search is the primary self-service rescue mechanism when staff encounter operational difficulties on the sales counter or workshop floor.

**Independent Test**: Can be verified by running the search filter on `/staff/manual` or role manuals with both conversational phrases and technical terms; both must return relevant procedures and FAQs.

**Acceptance Scenarios**:
1. **Given** a user opens the manual search bar,
   **When** they type beginner phrases such as "change money", "missing cash", "receipt paper", or "where is part",
   **Then** the search returns the matching procedure cards and FAQs.

2. **Given** a user types traditional technical terms such as "float", "discrepancy", "thermal", or "sku",
   **When** the search executes,
   **Then** the search continues to return the correct procedures without broken keyword matching.

3. **Given** a user views the manual search header,
   **When** the input is empty,
   **Then** the placeholder reads: "Search guides (e.g. change money, repair job, barcode, shelf location)...".

---

## Edge Cases

1. **Dual-Labeling Clarity**: Where industry standard or compliance terms are required (e.g. "SKU", "Work Order"), the plain-language term comes first with the technical acronym in parentheses, preventing legal or data confusion while remaining novice-friendly.
2. **Search Keyword Inflation**: Adding beginner tags to procedures must not dilute search precision or produce false positives for unrelated short queries.
3. **Role Redirection Messages**: Toast notifications and redirect notices for unauthorized routes (e.g. non-cashier attempting POS) must reflect beginner-friendly destinations.
4. **Mobile & Narrow Viewports**: Longer plain-language labels in the sidebar (e.g. "Daily Register History & Past Receipts") must truncate gracefully with tooltips or wrap cleanly without breaking sidebar responsiveness.

---

## Requirements

### Functional Requirements

- **FR-001**: System MUST update `STAFF_NAV_ITEMS` in `lib/staff/navigation.ts` with plain-language labels:
  - "Fast-Lane POS" ➔ "Cash Register (Checkout)"
  - "Work Order Queue" ➔ "Repair Jobs (Work Orders)"
  - "Stock & Shelf Finder" ➔ "Find Parts & Shelf Location"
  - "Model Fitment Search" ➔ "Check What Fits (Compatibility)"
  - "Item Code Price Check" ➔ "Quick Price Checker"
  - "Purchase History" ➔ "Daily Register History & Past Receipts"
  - "Punch Clock" ➔ "Time Clock (Clock In / Out)"
  - "User Manual" ➔ "Step-by-Step Guides (How-To)"
- **FR-002**: System MUST update `getStaffViewTitle` in `lib/staff/navigation.ts` to return "Cash Register (Checkout)" for `/staff` and `/staff/pos`.
- **FR-003**: System MUST update `ROLE_ROUTE_CONFIG` redirection messages to refer to "Cash Register", "Repair Jobs", "Find Parts", and "Time Clock".
- **FR-004**: System MUST rewrite procedures, onboarding tasks, cheat sheets, and FAQs in `lib/manual/manual-data.ts` across Cashier, Mechanic, Inventory, and Admin manuals using beginner-friendly language while preserving structured schemas (`ManualProcedure`, `ManualFaq`, `CheatSheetSection`).
- **FR-005**: System MUST include dual-keywords in procedure `tags` and FAQ question/answer text in `lib/manual/manual-data.ts` to support both conversational and technical queries.
- **FR-006**: System MUST update `manual-header.tsx` search input placeholder to: `Search guides (e.g. change money, repair job, barcode, shelf location)...`.
- **FR-007**: System MUST ensure `procedure-card.tsx` and `faq-accordion.tsx` render plain-language step verbs and subtitles cleanly with semantic design tokens.
- **FR-008**: System MUST update all automated manual tests in `lib/manual/__tests__/` and any navigation tests to validate new terminology and dual-keyword searchability.

### Non-Functional Requirements & Design Tokens

- **NFR-001**: All UI updates MUST strictly use semantic CSS tokens from `app/globals.css` and `lib/tokens.ts` (zero hardcoded hex/RGB values).
- **NFR-002**: All interactive controls MUST satisfy WCAG 2.1 AA accessibility standards (keyboard focusable, high contrast, screen reader readable).
- **NFR-003**: Reading level for all manuals MUST target an accessible 8th-grade / high-school reading level free from corporate acronyms.

---

## Success Criteria

1. **Zero Unexplained Acronyms**: 100% of technical acronyms (SKU, SOP, RO, RBAC, COGS, Float) in user-facing manuals and navigation have immediate plain-language translations or parenthetical explanations.
2. **First-Day Task Clarity**: A first-time user can identify the correct navigation tab for checking out sales, clocking in, finding a shelf, and checking bike parts within 5 seconds without training.
3. **100% Dual-Term Search Hit Rate**: 10 out of 10 test queries using beginner terms ("change money", "missing cash", "receipt paper") and technical terms ("float", "discrepancy", "thermal") locate the corresponding guide.
4. **Automated Test Regression Rate**: 100% pass rate on TypeScript type check (`npx tsc --noEmit`) and Node test suite (`npm test`).
