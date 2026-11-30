# Quickstart & Verification Guide: SIAA-124

## 1. Overview

This guide provides step-by-step instructions to verify that the Diagnostic & Labor Checklist toggles persist across drawer closures, page reloads, and work order status transitions.

---

## 2. Automated Verification (Fast Path)

Run unit and integration tests covering labor tasks persistence:

```bash
cd swift
npm test lib/workshop/__tests__/labor-tasks-persistence.test.ts
npm test lib/workshop/__tests__/claim-and-start-guard.test.ts
npm run typecheck
```

---

## 3. Manual Verification Scenarios

### Scenario 1: Toggle Checklist Tasks & Close/Reopen Drawer
1. Open `/staff/work-orders` in the browser as an on-shift mechanic (or with admin role).
2. Click **Inspect** on an active work order in `IN PROGRESS` or `PENDING_PARTS` status.
3. Observe the **Diagnostic & Labor Checklist** section:
   - Checkbox items are displayed (e.g., Task 1, 2, 3).
4. Click on task 2 ("Execute scheduled repair service").
   - Observe immediate checkbox toggle to checked with strikethrough styling.
   - Observe status badge/indicator shows "Saving..." then "Saved" (or click "Save Checklist" if explicit save mode is used).
5. Click **Close Details** (or click backdrop to dismiss).
6. Click **Inspect** again on the same work order.
7. **Verification**: Task 2 remains checked. The toggle was not lost!

---

### Scenario 2: Page Reload Persistence
1. With task 2 (and/or task 3) checked from Scenario 1, reload the browser page (`F5` or `Ctrl+R`).
2. Once the floor queue loads, click **Inspect** on that work order.
3. **Verification**: All previously checked tasks are rehydrated and remain checked.

---

### Scenario 3: Starting a Job Does Not Falsely Complete Tasks
1. Identify a work order in `QUEUED` status that has been claimed.
2. Click **Inspect** to check the checklist before starting:
   - Task 1 is NOT pre-checked artificially (unless previously saved).
3. Click **Start Job** to transition to `IN PROGRESS`.
4. Open the drawer:
   - **Verification**: The checklist items retain their true states. Task 1 is not synthetically forced to completed unless the mechanic specifically checked it off.

---

### Scenario 4: Status Transition Integrity
1. On an `IN PROGRESS` order with task 1 checked and task 2 unchecked:
2. Transition the order to `PENDING_PARTS` (via "Wait for Parts").
3. Reopen the drawer:
   - **Verification**: Task 1 is still checked; task 2 is still unchecked.
4. Transition back to `IN PROGRESS` (via "Resume Service").
5. Reopen the drawer:
   - **Verification**: All checklist states are preserved without reset.
