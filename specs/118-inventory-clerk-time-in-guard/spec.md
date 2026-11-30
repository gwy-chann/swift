# Feature Specification: Inventory Clerk Active Shift Time-In Guard & Companion Phone Scanner Pairing

**Feature Branch**: `feat/SIAA-118-inventory-clerk-time-in-guard`  
**Created**: 2026-11-30  
**Status**: In Progress  
**Jira Issue**: [SIAA-118](https://the-three-devsketeers.atlassian.net/browse/SIAA-118)  
**Parent Epic**: [SIAA-109](https://the-three-devsketeers.atlassian.net/browse/SIAA-109) / [SIAA-5](https://the-three-devsketeers.atlassian.net/browse/SIAA-5)  
**Target Views**: Staff Price Checker (`/staff/pricecheck`), Staff Find Parts (`/staff/search`), and Inventory User Manual (`/manual/inventory`)

---

## 1. Executive Summary & Objective

In busy motorcycle retail and stockroom warehouse environments, inventory clerks are responsible for critical operational workflows: shelf barcode verification, retail price checks, inbound shipments receiving, and physical stock count adjustments. To guarantee audit trail integrity, stock adjustment accountability, and compliance, all stockroom tools must enforce active shift attendance.

Previously, while Cashiers in `/staff/pos` were prevented from completing sales or pairing mobile barcode scanners when timed out (enforced via SIAA-74 and SIAA-111), the Inventory Clerk tools on `/staff/pricecheck` (Price Checker) lacked an attendance guard and lacked mobile companion barcode scanner pairing.

This specification enforces:
1. **Active Shift Time-In Guard on Price Checker (`/staff/pricecheck`)**:
   - Prevent executing barcode or SKU price lookups when the staff member is not clocked in on an active shift (`!isTimedIn`).
   - Display a prominent Off-Shift Attendance Guard Banner with a direct navigation link to the Punch Clock (`/staff/clock`).
   - Intercept price lookup attempts (Enter keypress, "Check Price" button, or selecting a SKU from the reference schedule table) and trigger `ActiveShiftGuardModal` directing the clerk to time in.
2. **Companion Phone Scanner Pairing on Inventory Tools**:
   - Introduce the Top Action Bar with terminal identifier (`Stockroom Price Checker`, `Terminal INV-01`) and the `[Pair Phone Scanner]` action button on `/staff/pricecheck`.
   - Wire `usePosScannerChannel` to ingest phone camera scans into the Price Checker input and trigger immediate lookup.
   - Restrict scanner pairing strictly to active shifts: if the clerk is timed out, the pairing button is hidden or blocked with an alert.
   - Also add mobile companion scanner pairing to `/staff/search` (Find Parts) so that shelf searches can be performed hands-free with mobile camera scans while on shift.
3. **Inventory Clerk Manual (`/manual/inventory` & `MANUAL_INVENTORY`)**:
   - Add the dedicated "Time Clock" procedure explaining how to clock in, record breaks, and clock out.
   - Add explicit alerts documenting the mandatory attendance requirement before stock adjustments, price verification, or mobile scanner pairing can proceed.

---

## 2. User Stories & Acceptance Criteria (Mike Cohn & Gherkin Format)

### Primary User Story (SIAA-118)

* **As an** Inventory Clerk operating in the stockroom or warehouse aisles,  
* **I want** the system to require an active clocked-in shift before allowing price lookups, mobile companion scanner pairing, or stock count adjustments,  
* **So that** all stockroom floor operations and inventory activities are attributed to an accountable, on-duty staff member and cannot be executed while off-shift.

---

### Scenario 1: Block Price Check When Inventory Clerk Is Timed Out (Priority: P1)

* **Given** an inventory clerk is on `/staff/pricecheck`  
* **And Given** the inventory clerk is NOT currently timed in (`shiftStatus` is `'idle'`, `'completed'`, or `'break'`, or `isShiftActive` is `false`)  
* **When** the clerk enters a SKU/barcode and clicks "Check Price", presses Enter, or selects a SKU row  
* **Then** the price check MUST NOT execute  
* **And Then** the `ActiveShiftGuardModal` MUST open explaining that an active shift is required, with a button to navigate to `/staff/clock`.

---

### Scenario 2: Allow Price Check When Inventory Clerk Is Actively on Shift (Priority: P1)

* **Given** an inventory clerk is actively timed in (`shiftStatus === 'on_shift'` and `isShiftActive === true`)  
* **When** the clerk enters a SKU/barcode or scans an item  
* **Then** the product pricing card, margin calculation, and price schedule render immediately.

---

### Scenario 3: Pair Phone Scanner on Price Checker When Timed In (Priority: P1)

* **Given** an inventory clerk is on `/staff/pricecheck` and actively timed in  
* **When** they view the top action bar  
* **Then** the "Pair Phone Scanner" action button is visible and active  
* **And When** they pair their smartphone camera scanner, any barcode scanned on the mobile device streams into `/staff/pricecheck` and triggers automatic price lookup.

---

### Scenario 4: Block Phone Scanner Pairing When Off-Shift (Priority: P1)

* **Given** an inventory clerk is on `/staff/pricecheck` or `/staff/search`  
* **And Given** the clerk is NOT timed in  
* **Then** the off-shift attendance guard banner displays: "Shift Inactive: You are currently timed out. You must time in on the Punch Clock before pairing a phone scanner or checking item prices."  
* **And** the "Pair Phone Scanner" button is hidden.
