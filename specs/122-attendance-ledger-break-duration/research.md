# Research & Architecture Decisions: 122 - Staff Attendance History Ledger Break Duration Column

**Feature**: `122-attendance-ledger-break-duration`  
**Jira Ticket**: [SIAA-122](https://the-three-devsketeers.atlassian.net/browse/SIAA-122)  
**Date**: 2026-12-01  

---

## 1. Context & Architectural Overview

The SWIFT Admin Attendance view (`/admin/attendance`) provides shop managers and administrators with a centralized shift history ledger. Previously, the ledger presented:
- `Staff Member`
- `Shift Date`
- `Time In`
- `Time Out`
- `Duration` (net shift duration)
- `Terminal`
- `Status` (On Shift, Break, Completed)

While summary cards tracked counts for "CURRENTLY ON BREAK" and shifts had a "Break" badge, administrators lacked direct visibility into how long staff members spent on breaks during each shift. Under labor compliance standards, managers need to audit whether employees took their mandated 15-minute rest intervals and 30-to-60-minute meal breaks, and whether active breaks exceed allowable windows.

---

## 2. Technical Stack Constraints

- **Next.js 16 (App Router)**: Server Actions in `lib/admin/attendance-actions.ts` and React 19 Client Component `AttendanceLedgerTable` in `components/admin/attendance/attendance-ledger-table.tsx`.
- **Database / Backend**: PostgreSQL via Supabase. Table `public.staff_shifts` optionally tracks `break_duration_seconds`, while `public.staff_shift_audit_logs` records discrete `break_start` and `break_end` action timestamps.
- **Tailwind CSS v4**: Strict adherence to semantic design tokens (`text-accent`, `font-bold`, `font-mono`, `border-border-subtle`, `text-text-muted`, `bg-bg-subtle`). Zero hardcoded hex or RGB colors.
- **TypeScript 5**: Complete type safety for `AdminStaffShift`, DTOs, and mapper functions.

---

## 3. Break Duration Calculation & Formatting Architecture

### 3.1 Cumulative Break Duration Computation

Break intervals per shift occur when employees punch out to break and back in via `public.toggle_shift_break`.

There are two scenarios:
1. **Shifts with `break_duration_seconds` column**:
   If `staff_shifts` contains a pre-calculated or stored `break_duration_seconds` column (or computed via SQL view / join on `staff_shift_audit_logs`), this value is directly utilized.
2. **Dynamic In-Progress Break Calculation**:
   When a shift has `status === 'break'`, the elapsed time since the current break began must be added to any previously accumulated break seconds:
   $$\text{Current Break Duration} = \text{accumulatedSeconds} + \max(0, \lfloor(\text{nowMs} - \text{breakStartMs}) / 1000\rfloor)$$

### 3.2 String Formatting Rules

- Standard duration format matches the existing `formatSecondsToDuration`: `"HHh MMm"` (e.g., `"00h 45m"`).
- For shifts with zero breaks ($0$ seconds) or completed shifts without breaks, return `"00h 00m"` or a clean placeholder `"—"` as specified in Acceptance Scenario 3.
- When an employee is currently on break, highlight the duration with `text-accent font-bold` and an optional subtle indicator (e.g. pulse dot or active badge) to distinguish ongoing breaks from completed intervals.

---

## 4. UI Column Alignment & Responsive Table Architecture

### 4.1 Header Positioning

The table header sequence in `AttendanceLedgerTable`:
1. `Staff Member` (`<th>`)
2. `Shift Date` (`<th>`)
3. `Time In` (`<th>`)
4. `Time Out` (`<th>`)
5. `Duration` (`<th>`)
6. **`Break Duration`** (`<th>`) *(New column)*
7. `Terminal` (`<th>`)
8. `Status` (`<th className="text-center">`)

### 4.2 Cell Data Formatting

```tsx
{/* Break Duration */}
<td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
  {isOnBreak ? (
    <div className="flex items-center gap-1.5 text-accent font-bold">
      <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
      <span>{shift.breakDuration || formatSecondsToDuration(shift.breakDurationSeconds)}</span>
    </div>
  ) : shift.breakDurationSeconds > 0 ? (
    <span className="text-text-primary font-medium">
      {shift.breakDuration}
    </span>
  ) : (
    <span className="text-text-muted">
      {shift.breakDuration || '—'}
    </span>
  )}
</td>
```

---

## 5. Verification & Testing Strategy

1. **Unit Tests**:
   - `lib/admin/__tests__/attendance-utils.test.ts`: Verify `formatSecondsToDuration`, break duration calculation, active break calculation.
   - `lib/admin/__tests__/attendance-actions.test.ts`: Verify `getAdminStaffAttendanceAction` returns `breakDuration` and `breakDurationSeconds` correctly populated on all returned shifts.
   - `lib/admin/__tests__/attendance-ledger-break-duration.test.ts`: Focused component and data tests verifying table headers, row rendering, placeholder for zero-break shifts, and active break highlight.
2. **Typecheck & Linter**:
   - `npx tsc --noEmit`
   - `npm run lint`
