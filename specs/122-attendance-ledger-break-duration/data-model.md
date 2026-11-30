# Data Model Specification: 122 - Staff Attendance History Ledger Break Duration Column

**Feature**: `122-attendance-ledger-break-duration`  
**Jira Ticket**: [SIAA-122](https://the-three-devsketeers.atlassian.net/browse/SIAA-122)  
**Date**: 2026-12-01  

---

## 1. Domain Entities & Interfaces

### 1.1 `AdminStaffShift` (Enriched Ledger View Model)

```typescript
export interface AdminStaffShift {
  id: string;
  profileId: string;
  staffName: string;
  staffRole?: string;
  terminalId: string;
  date: string;              // YYYY-MM-DD
  isToday: boolean;
  timeIn: string;            // Formatted 12-hour local time (e.g., "08:00:00 AM")
  clockInIso: string;        // ISO 8601 UTC
  timeOut: string;           // Formatted 12-hour local time or "-- Active Shift --"
  clockOutIso: string | null;
  duration: string;          // Formatted shift duration (e.g., "08h 30m")
  durationSeconds: number;   // Total shift duration in seconds
  breakDuration: string;     // Formatted cumulative break duration (e.g., "00h 45m" or "—")
  breakDurationSeconds: number; // Cumulative break duration in seconds
  status: 'on_shift' | 'break' | 'completed';
  statusLabel: 'On Shift' | 'Break' | 'Completed';
  isExtendedShift: boolean;  // Flags shifts exceeding 16 continuous hours
  notes?: string | null;
}
```

### 1.2 `DbStaffShift` (Database Entity Layer)

```typescript
export interface DbStaffShift {
  id: string;
  profile_id: string;
  staff_name: string;
  terminal_id: string;
  clock_in: string;                 // ISO 8601 UTC
  clock_out: string | null;         // ISO 8601 UTC
  duration_seconds: number | null;  // Shift duration in seconds
  break_duration_seconds?: number | null; // Optional cumulative break duration
  status: 'on_shift' | 'break' | 'completed';
  notes: string | null;
  created_at: string;
  updated_at: string;
}
```

### 1.3 `DbStaffShiftAuditLog` (Break Transition Audit Ledger)

```typescript
export interface DbStaffShiftAuditLog {
  id: string;
  shift_id: string;
  profile_id: string;
  terminal_id: string;
  action: 'clock_in' | 'clock_out' | 'break_start' | 'break_end';
  notes: string | null;
  created_at: string; // ISO 8601 UTC
}
```

---

## 2. State & Calculation Rules

### 2.1 State Matrix

| Shift Status | Break Activity | Break Duration Display | Visual Treatment |
| :--- | :--- | :--- | :--- |
| `on_shift` | No breaks taken | `"—"` (or `"00h 00m"`) | `text-text-muted` |
| `on_shift` | Completed breaks | `"00h 30m"` | `text-text-primary font-medium` |
| `break` | Active break in progress | Current elapsed break (e.g., `"00h 15m"`) | `text-accent font-bold` with pulse dot |
| `completed` | Zero breaks | `"—"` | `text-text-muted` |
| `completed` | One or more breaks | Cumulative break time (e.g., `"01h 00m"`) | `text-text-primary font-medium` |

---

## 3. Storage & Schema Migration

- If `break_duration_seconds` column exists or is added via migration:
  - `ALTER TABLE public.staff_shifts ADD COLUMN IF NOT EXISTS break_duration_seconds INTEGER DEFAULT 0;`
  - In `toggle_shift_break` or upon `clock_out_shift`, cumulative break time is updated.
- In-memory mock shifts (`MOCK_ADMIN_SHIFTS`) are updated with realistic `breakDuration` and `breakDurationSeconds`.
