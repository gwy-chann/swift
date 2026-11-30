# Quickstart & Verification Guide: 122 - Staff Attendance History Ledger Break Duration Column

**Feature**: `122-attendance-ledger-break-duration`  
**Jira Ticket**: [SIAA-122](https://the-three-devsketeers.atlassian.net/browse/SIAA-122)  
**Date**: 2026-12-01  

---

## 1. Quick Verification Overview

This feature adds a dedicated "Break Duration" column to the Staff Attendance ledger (`/admin/attendance`) between the "Duration" and "Terminal" columns.

---

## 2. Test Execution

Run the targeted unit and component tests:

```bash
# In the worktree root:
node --experimental-strip-types --test lib/admin/__tests__/attendance-utils.test.ts
node --experimental-strip-types --test lib/admin/__tests__/attendance-actions.test.ts
node --experimental-strip-types --test lib/admin/__tests__/attendance-ledger-break-duration.test.ts
```

Run TypeScript compilation check:

```bash
npx tsc --noEmit
```

---

## 3. Visual Verification Scenarios

### Scenario 1: Navigate to `/admin/attendance`
1. Open the Admin Attendance view.
2. Confirm the table header sequence:
   - `Staff Member` | `Shift Date` | `Time In` | `Time Out` | `Duration` | **`Break Duration`** | `Terminal` | `Status`

### Scenario 2: Completed Shift with Breaks
1. Inspect rows for completed shifts where breaks were recorded.
2. Verify the Break Duration displays formatted time, e.g., `"00h 45m"`.

### Scenario 3: Completed Shift Without Breaks
1. Inspect rows for completed shifts where no breaks were recorded.
2. Verify the Break Duration displays placeholder `"—"`.

### Scenario 4: Shift Currently on Break
1. Inspect any staff member currently on break (`status === 'break'`).
2. Verify the Break Duration cell highlights with `text-accent font-bold` and an animated pulse indicator showing active elapsed break time.
