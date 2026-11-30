# Verification & Quickstart Guide: SIAA-123

This document provides rapid end-to-end instructions for verifying the fixes for Jira ticket **SIAA-123**.

---

## 1. Automated Test Execution

Run the targeted test suites inside the worktree directory:

```bash
cd swift/.worktrees/SIAA-123

# Run the dedicated SIAA-123 test suite
node --env-file=.env.test --experimental-strip-types --test lib/workshop/__tests__/claim-and-start-guard.test.ts

# Run the workshop state machine regression suite
node --env-file=.env.test --experimental-strip-types --test lib/workshop/__tests__/status-transition.test.ts
```

Expected Output:
```text
✔ Claiming Unassigned Work Order keeps status as QUEUED and assigns mechanic
✔ Attempting to start an unassigned work order is rejected with guard error
✔ Starting an assigned work order transitions to IN PROGRESS and records started_at
✔ State machine transition tests pass with 0 regressions
```

---

## 2. Manual End-to-End Walkthrough

### Scenario 1: Verify Unassigned Work Order Cannot Be Started
1. Launch the local dev server: `npm run dev`.
2. Punch in or log in as an on-shift mechanic and navigate to `/staff/work-orders`.
3. Locate an unassigned work order card in `QUEUED` status (e.g. WO-2026-2545).
4. **Assert**:
   - The card shows "Claim Job" button.
   - The card DOES NOT show "Start Job" button.

### Scenario 2: Claiming Retains QUEUED Status
1. On `/staff/work-orders`, click "Claim Job" on the unassigned work order.
2. **Assert**:
   - A success toast displays: `Job <order_number> successfully claimed!`.
   - The card status badge remains `QUEUED` (yellow/warning badge).
   - The mechanic name updates to your technician profile.
   - The action button changes to "Start Job".
   - The job has NOT transitioned to `IN PROGRESS`.

### Scenario 3: Real-Time Synchronization to Admin Dashboard
1. Open a second browser tab and navigate to `/admin/repairs`.
2. Locate the work order claimed in Scenario 2.
3. **Assert**:
   - The table row and grid card display the assigned mechanic's name.
   - The status is displayed as `QUEUED`.
   - No manual browser refresh was required.

### Scenario 4: Starting the Assigned Job
1. Return to `/staff/work-orders` and click "Start Job".
2. **Assert**:
   - Status badge transitions to `IN PROGRESS` (blue/info badge).
   - Timer begins counting elapsed labor minutes.
   - Card action buttons update to "Pending Parts" and "Complete".
3. Return to `/admin/repairs` tab.
4. **Assert**:
   - The repair card and table row update to `IN PROGRESS` in real time.
