# Quickstart Verification Guide: SIAA-115 Dedicated User Manuals

**Feature**: SIAA-115 Dedicated Role-Specific User Manuals & Master Admin Manual  
**Branch**: `feat/SIAA-115-role-dedicated-user-manuals`  

---

## 1. Quick Verification Steps

### Step 1: Run the Automated Unit Tests
```bash
npm test -- "lib/manual/__tests__/manual-routing-search.test.ts"
```
Ensure all routing and search unit test suites pass.

### Step 2: Run Full TypeScript Type Check
```bash
npx tsc --noEmit
```
Confirm zero type compilation errors.

---

## 2. Walkthrough Scenarios

### Scenario A: Cashier Workflow
1. Navigate to `http://localhost:3000/manual/cashier`.
2. Verify:
   - Header displays "Cashier User Manual" with badge and role mission.
   - Day-1 Onboarding checklist with 4 rapid setup steps.
   - 5 dedicated procedures:
     1. Shift Punch Clock (`/staff/clock`)
     2. POS Register Checkout Guide (`/staff/pos`)
     3. Fast Price & Stock Check (`/staff/pricecheck`)
     4. Sales History & Receipt Reprinting (`/staff/history`)
     5. Cash Drawer Balancing & End-of-Day Checklist
   - Visual badges: `[TIP]`, `[IMPORTANT]`, `[CAUTION]`.
   - Role FAQs section (e.g. Scratched barcodes, cash tender discrepancies).
   - Click "Print Cheat-Sheet" and check browser print preview for clean 1-page format without navigation clutter.

### Scenario B: Mechanic / Technician Workflow
1. Navigate to `http://localhost:3000/manual/mechanic`.
2. Verify:
   - Header displays "Mechanic & Technician User Manual".
   - 4 dedicated procedures:
     1. Shift Punch Clock (`/staff/clock`)
     2. Workshop Work Orders Lifecycle (`/staff/work-orders`)
     3. MotoMatcher Parts Compatibility (`/staff/compat`)
     4. Workshop Stock Search (`/staff/search`)
   - Visual badges and role FAQs.
   - Click "Print Cheat-Sheet".

### Scenario C: Inventory Clerk Workflow
1. Navigate to `http://localhost:3000/manual/inventory`.
2. Verify:
   - Header displays "Inventory Clerk User Manual".
   - 5 dedicated procedures:
     1. Receiving Stock & Inbound Deliveries
     2. Parts Catalog Management (`/admin/inventory`)
     3. Low-Stock Monitoring & Reorder Warnings
     4. Barcode Verification & Shelf Tagging (`/staff/pricecheck`)
     5. Physical Stock Count Audits & Discrepancies
   - Click "Print Cheat-Sheet".

### Scenario D: Store Administrator Master Hub
1. Navigate to `http://localhost:3000/admin/manual`.
2. Verify:
   - Tabbed navigation: `[Admin Governance]`, `[Cashier Manual]`, `[Mechanic Manual]`, `[Inventory Clerk Manual]`, `[All Unified]`.
   - General store governance covers:
     - Staff & Access Control (`/admin/users`)
     - Attendance & Time Monitoring (`/admin/attendance`)
     - Workshop Labor Rates & Service Menu (`/admin/rates` & `/admin/repairs`)
     - Business Reports & Financial Analytics (`/admin/reports`)
     - Audit & Security Logs (`/admin/logs`)
   - Switching tabs reveals the full content of any staff manual for training and audit purposes.
   - Live search filters procedures in real time across the selected tab or across all manuals.

### Scenario E: Role Auto-Redirection
1. Navigate to `http://localhost:3000/manual`.
2. As an Admin user, verify immediate redirect to `/admin/manual`.
3. As a Cashier user, verify immediate redirect to `/manual/cashier`.
4. As a Mechanic user, verify immediate redirect to `/manual/mechanic`.
5. As an Inventory Clerk user, verify immediate redirect to `/manual/inventory`.
6. As a guest or unauthenticated user, verify presentation of the role directory cards to select a manual.
