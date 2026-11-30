# Quickstart & Verification Guide: Simplify System Terminologies

**Feature**: `117-simplify-system-terminologies`
**Jira Ticket**: `SIAA-117`
**Date**: 2026-11-30

## Verification Scenarios

### 1. Navigation Label Verification
1. Start the development server or open the staff terminal layout:
   ```bash
   npm run dev
   ```
2. Navigate to `http://localhost:3000/staff`.
3. Check the left navigation bar:
   - "Cash Register (Checkout)" is visible for `/staff/pos`.
   - "Repair Jobs (Work Orders)" is visible for `/staff/work-orders`.
   - "Find Parts & Shelf Location" is visible for `/staff/search`.
   - "Check What Fits (Compatibility)" is visible for `/staff/compat`.
   - "Quick Price Checker" is visible for `/staff/pricecheck`.
   - "Daily Register History & Past Receipts" is visible for `/staff/history`.
   - "Time Clock (Clock In / Out)" is visible for `/staff/clock`.
   - "Step-by-Step Guides (How-To)" is visible for `/staff/manual`.
4. Verify the top header displays "Cash Register (Checkout)" when on `/staff/pos`.

### 2. Cashier Manual Plain-Language Walkthrough
1. Navigate to `/staff/manual?role=cashier` (or `/manual/cashier`).
2. Read the onboarding checklist:
   - Verify task mentions: "Learn the Cash Register (Checkout)", "Count Starting Drawer Money (Change Fund)", "Perform End-of-Day Cash Drawer Count".
3. Open the "Starting Drawer Money (Change Fund)" procedure:
   - Verify it defines float as money placed in the drawer to provide change to customers.
4. Open the "End-of-Day Cash Drawer Count" procedure:
   - Verify "Discrepancy (Over / Short)" is explained as "Cash Difference (Extra Money or Missing Money)".
   - Verify "Safe Drop" is explained as transferring large bills to the store safe.
5. Check receipt roll replacement:
   - Verify "Thermal Paper" is referenced as "Receipt Paper Roll".

### 3. Dual-Keyword Search Test
1. In the search box on `/staff/manual`, test beginner queries:
   - Query: `change money` ➔ Returns "Starting Drawer Money (Change Fund)".
   - Query: `missing cash` ➔ Returns "End-of-Day Cash Drawer Count".
   - Query: `receipt paper` ➔ Returns "Replace Receipt Paper Roll".
   - Query: `fix bike` ➔ Returns Workshop repair procedures.
2. In the search box, test technical queries:
   - Query: `float` ➔ Returns "Starting Drawer Money (Change Fund)".
   - Query: `discrepancy` ➔ Returns "End-of-Day Cash Drawer Count".
   - Query: `thermal` ➔ Returns "Replace Receipt Paper Roll".
   - Query: `sku` ➔ Returns Inventory procedures.

### 4. Automated Test Run
Execute the manual test suite:
```bash
node --env-file=.env.test --experimental-strip-types --test lib/manual/__tests__/manual-routing-search.test.ts
```
Expected result: 100% passing tests.
