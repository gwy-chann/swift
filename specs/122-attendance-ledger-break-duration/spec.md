# Feature Specification: 122 - Staff Attendance History Ledger Break Duration Column

**Feature Branch**: `feat/SIAA-122-attendance-break-duration`  
**Jira Ticket**: [SIAA-122](https://the-three-devsketeers.atlassian.net/browse/SIAA-122)  
**Created**: 2026-12-01  
**Status**: Draft  
**Input**: User description: "https://the-three-devsketeers.atlassian.net/browse/SIAA-122: feat(attendance): add break duration column to staff attendance history ledger"

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - View Dedicated Break Duration in Attendance Ledger (Priority: P1)

As a Store Administrator or Shop Manager,  
I want to see a dedicated "Break Duration" column in the Staff Attendance table (`/admin/attendance`),  
So that I can immediately audit employee meal and rest break lengths, verify labor compliance, and distinguish productive working hours from break intervals.

**Why this priority**: Core value of ticket SIAA-122. Direct visibility into break lengths per shift is required for store compliance and auditing.

**Independent Test**: Can be tested by navigating to `/admin/attendance` and verifying that the table renders the "Break Duration" column header between "Duration" and "Terminal", correctly showing formatted cumulative break times for each shift.

**Acceptance Scenarios**:

1. **Scenario 1: Break Duration Column Rendered in Table**
   - **Given** an administrator navigates to `/admin/attendance` (Staff Attendance)
   - **When** the shift attendance ledger renders
   - **Then** a "Break Duration" column is displayed in the table between Duration and Terminal.

2. **Scenario 2: Shift with Completed Breaks**
   - **Given** a shift where one or more meal or rest breaks were taken
   - **When** viewing the shift row in the attendance table
   - **Then** the Break Duration column displays the formatted cumulative break duration (e.g., "00h 45m" or "01h 00m").

3. **Scenario 3: Shift Without Breaks**
   - **Given** an employee completed a shift with no recorded breaks
   - **When** viewing their shift record
   - **Then** the Break Duration column displays a clear placeholder (e.g., "—" or "00h 00m").

---

### User Story 2 - Real-Time In-Progress Break Highlight (Priority: P2)

As a Store Administrator,  
I want in-progress breaks (`status = 'break'`) to be visually distinguished with real-time elapsed break duration and accent styling in the Break Duration column,  
So that I can see at a glance which employees are currently on pause and how long they have been away from their station.

**Why this priority**: Prevents shift confusion and gives immediate real-time feedback for active floor management without having to open shift details or audit logs.

**Independent Test**: Can be tested with an active shift in "break" state, confirming that the Break Duration cell highlights with accent styling (`text-accent font-bold`) and includes an active break indication.

**Acceptance Scenarios**:

1. **Scenario 4: Active In-Progress Break Highlight**
   - **Given** an employee currently on break (`status = 'break'`)
   - **When** viewing the attendance ledger in real time
   - **Then** the Break Duration column indicates the active/elapsed break duration with a distinctive accent highlight.

---

### User Story 3 - Preserved Shift Filtering, Search, and Pagination (Priority: P3)

As a Store Administrator,  
I want the Break Duration column to remain perfectly aligned across search filtering, status filtering, date presets, and pagination,  
So that ledger data remains consistent and tabular integrity is preserved across all viewport widths.

**Why this priority**: Ensures zero regression to existing attendance ledger functionality (filters, search, pagination, mobile/responsive layout).

**Independent Test**: Can be tested by changing filters (e.g. status filter "Break", date presets, or staff search) and verifying that Break Duration rows stay aligned with their column header.

**Acceptance Scenarios**:

1. **Given** an administrator applies filters (e.g. status = "break" or search query)
   - **When** the ledger updates
   - **Then** the Break Duration values accurately correspond to the filtered rows and pagination controls work without offset.

---

### Edge Cases

- **Shift with multiple discrete breaks**: The system must sum all completed break intervals (plus any active break) into a single cumulative total.
- **Shift crossing midnight while on break**: Duration math must calculate differences using UTC epoch timestamps so midnight crossings do not result in negative durations.
- **Negative or corrupt duration values**: System must clamp duration to 0 and render "00h 00m" or "—".
- **Legacy shifts without break audit events**: Shits with null or undefined break duration data must render placeholder "—" gracefully without throwing runtime errors.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST render a dedicated `<th>Break Duration</th>` column header between `Duration` and `Terminal` in the `AttendanceLedgerTable` (`components/admin/attendance/attendance-ledger-table.tsx`).
- **FR-002**: The system MUST render a matching `<td>` in each table row displaying the shift's cumulative break duration.
- **FR-003**: The `AdminStaffShift` TypeScript domain interface MUST expose `breakDuration: string` and `breakDurationSeconds: number`.
- **FR-004**: The system MUST compute cumulative break duration (in seconds) from shift break audit logs (`staff_shift_audit_logs`) or read from `break_duration_seconds` if present on the `staff_shifts` record.
- **FR-005**: For shifts with no breaks taken (0 seconds), the system MUST display a clear placeholder ("—" or "00h 00m").
- **FR-006**: For active shifts where `status === 'break'`, the Break Duration cell MUST render with distinctive accent styling (`text-accent font-bold`) to indicate an in-progress break.
- **FR-007**: Formatting utilities in `attendance-utils.ts` and `attendance-actions.ts` MUST handle cumulative break duration calculation, defaulting, and formatted display strings ("HHh MMm").
- **FR-008**: Mock data (`MOCK_ADMIN_SHIFTS`) MUST provide realistic break durations for active, on-break, and completed shifts to ensure deterministic local development and testing.
- **FR-009**: All styling MUST strictly adhere to SWIFT Semantic Design Tokens (`app/globals.css`, `lib/tokens.ts`, zero hardcoded hex/RGB colors).

---

### Key Entities *(include if feature involves data)*

- **AdminStaffShift**: Enriched view model representing a staff attendance row for the Admin Attendance ledger.
  - `breakDuration`: Formatted string representation (e.g., `"00h 45m"`, `"01h 15m"`, or `"—"`).
  - `breakDurationSeconds`: Numeric cumulative duration of breaks taken during the shift in seconds.
- **StaffShiftAuditLog**: Immutable append-only record in `public.staff_shift_audit_logs` tracking `break_start` and `break_end` timestamps associated with `shift_id`.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of attendance ledger rows in `/admin/attendance` display the "Break Duration" column in the exact column sequence (between Duration and Terminal).
- **SC-002**: Administrators can immediately identify employee cumulative break duration in under 2 seconds without navigating to audit logs.
- **SC-003**: 0 hardcoded colors added; 100% compliance with SWIFT semantic design tokens (`text-accent`, `bg-bg-subtle`, `border-border-subtle`).
- **SC-004**: Automated test suite covers break duration formatting, active break highlights, edge case placeholders, and zero regressions on existing attendance tests.

---

## Assumptions

- Break intervals are triggered by staff punching break start/end on kiosks or terminals (`public.toggle_shift_break` RPC or offline punch store).
- If no break records exist for a shift, `breakDurationSeconds` defaults to 0 and displays "—".
- Existing attendance KPIs ("CURRENTLY ON BREAK", "ON SHIFT") remain unchanged and continue to reflect real-time counts.
