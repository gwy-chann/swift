# Tasks: 122 - Staff Attendance History Ledger Break Duration Column

**Feature**: `122-attendance-ledger-break-duration`  
**Jira Ticket**: [SIAA-122](https://the-three-devsketeers.atlassian.net/browse/SIAA-122)  
**Date**: 2026-12-01  

---

## Phase 1: Database Migration & Schema

- [x] **Task 1.1**: Create PostgreSQL migration `supabase/migrations/20261201100000_staff_shift_break_duration.sql` adding `break_duration_seconds INTEGER DEFAULT 0` column to `public.staff_shifts`.
- [x] **Task 1.2**: Update Prisma schema `prisma/schema.prisma` if `staff_shifts` model is tracked, or update DB types.

---

## Phase 2: Domain Models & Formatting Utilities (TDD)

- [x] **Task 2.1**: Update `AdminStaffShift` and `DbStaffShift` in `lib/types/logs.ts` with `breakDuration: string` and `breakDurationSeconds: number`.
- [x] **Task 2.2**: Write unit tests in `lib/admin/__tests__/attendance-utils.test.ts` for `formatBreakDuration` and break calculation handling:
  - Formatted completed breaks (e.g., 2700s -> "00h 45m")
  - Zero/null break seconds placeholder ("—")
  - Active break in progress highlight behavior
- [x] **Task 2.3**: Implement `formatBreakDuration` and related helpers in `lib/admin/attendance-utils.ts`.
- [x] **Task 2.4**: Update `MOCK_ADMIN_SHIFTS` in `lib/admin/mock-data/attendance-mock.ts` with realistic break durations for all mock entries.
- [x] **Task 2.5**: Update `mapDbRowToAdminShift` in `lib/admin/attendance-actions.ts` to compute and map `breakDuration` and `breakDurationSeconds`.
- [x] **Task 2.6**: Update `lib/admin/__tests__/attendance-actions.test.ts` to assert `breakDuration` and `breakDurationSeconds` presence and accuracy.

---

## Phase 3: UI Table Implementation

- [x] **Task 3.1**: In `components/admin/attendance/attendance-ledger-table.tsx`:
  - Add `<th>Break Duration</th>` column header between `Duration` and `Terminal`.
  - Add corresponding `<td>` rendering formatted break duration, placeholder "—" for shifts without breaks, and accent highlight (`text-accent font-bold` with pulse indicator) for active breaks.
- [x] **Task 3.2**: Write test file `lib/admin/__tests__/attendance-ledger-break-duration.test.ts` asserting:
  - Header column sequence (`Duration` ➔ `Break Duration` ➔ `Terminal`)
  - Completed shift with breaks renders formatted string (Scenario 2)
  - Shift with zero breaks renders placeholder "—" (Scenario 3)
  - Active break renders accent highlight (Scenario 4)

---

## Phase 4: Verification & Quality Gates

- [x] **Task 4.1**: Run test suite `node --experimental-strip-types --test lib/admin/__tests__/attendance-*.test.ts`.
- [x] **Task 4.2**: Run `npx tsc --noEmit` to verify type safety across the application.
- [x] **Task 4.3**: Run `npm run lint` to verify zero lint regressions.
- [x] **Task 4.4**: Update `tasks.md` with completion checkmarks.
