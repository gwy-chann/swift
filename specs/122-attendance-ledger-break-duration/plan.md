# Implementation Plan: 122 - Staff Attendance History Ledger Break Duration Column

**Feature**: `122-attendance-ledger-break-duration`  
**Jira Ticket**: [SIAA-122](https://the-three-devsketeers.atlassian.net/browse/SIAA-122)  
**Date**: 2026-12-01  
**Status**: Ready for Implementation  

---

## 1. Architecture & Component Boundary Mapping

```mermaid
flowchart TD
    DB[(staff_shifts & audit logs)] --> Actions[lib/admin/attendance-actions.ts]
    Mock[lib/admin/mock-data/attendance-mock.ts] --> Actions
    Utils[lib/admin/attendance-utils.ts] --> Actions
    Actions --> Page[app/admin/attendance/page.tsx]
    Page --> View[components/admin/attendance/attendance-view.tsx]
    View --> Table[components/admin/attendance/attendance-ledger-table.tsx]
    Table --> UI[Break Duration <th> & <td>]
```

### Affected Files:
1. `lib/types/logs.ts`: Update `AdminStaffShift` and `DbStaffShift` interfaces with `breakDuration: string` and `breakDurationSeconds: number`.
2. `lib/admin/attendance-utils.ts`: Add `formatBreakDuration(seconds: number | null | undefined, isOnBreak?: boolean)` and break duration calculation logic.
3. `lib/admin/attendance-actions.ts`: Enrich `mapDbRowToAdminShift` to extract and compute `breakDuration` and `breakDurationSeconds`.
4. `lib/admin/mock-data/attendance-mock.ts`: Add `breakDuration` and `breakDurationSeconds` to each mock shift item across all states (`on_shift`, `break`, `completed`).
5. `components/admin/attendance/attendance-ledger-table.tsx`: Add `<th>Break Duration</th>` between `Duration` and `Terminal`; add `<td>` rendering formatted duration, placeholder `"—"`, or `text-accent font-bold` active break indicator.
6. `supabase/migrations/20261201100000_staff_shift_break_duration.sql`: Migration to add `break_duration_seconds INTEGER DEFAULT 0` to `public.staff_shifts` and update RPCs.
7. Test Files:
   - `lib/admin/__tests__/attendance-utils.test.ts`
   - `lib/admin/__tests__/attendance-actions.test.ts`
   - `lib/admin/__tests__/attendance-ledger-break-duration.test.ts`

---

## 2. Design Tokens & Styling Compliance

In compliance with SWIFT Constitution Principle I:
- No hardcoded hex or RGB values.
- Header: `border-b border-border-subtle bg-bg-subtle/50 text-text-muted font-bold uppercase tracking-wider text-[10px]`
- Active Break cell: `text-accent font-bold` with `bg-accent animate-pulse`
- Standard Break cell: `text-text-primary font-medium`
- Zero Break placeholder: `text-text-muted font-medium`

---

## 3. Atomic Commit Plan

Following `.agents/rules/atomic-commit.md`:
- **Unit 1: Specification & Design artifacts**:
  `docs(specs): [SIAA-122] add specification, research, data model, contracts, and plan for break duration column`
- **Unit 2: Database Schemas & Migrations**:
  `feat(db): [SIAA-122] add break_duration_seconds column to staff_shifts schema`
- **Unit 3: Domain Models, Business Logic & Tests**:
  `feat(attendance): [SIAA-122] update AdminStaffShift domain models and add break duration formatting utilities and tests`
- **Unit 4: UI Components & Route Views**:
  `feat(admin-attendance): [SIAA-122] add Break Duration column to AttendanceLedgerTable`
- **Unit 5: Tasks Completion & Sync**:
  `docs(specs): [SIAA-122] mark tasks complete and sync documentation`
