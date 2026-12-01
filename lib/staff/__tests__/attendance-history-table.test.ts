import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PunchStore } from '../../store/punch-store.ts';
import type { PunchLog as DbPunchLog } from '../../types/logs.ts';
import {
  PunchLogSchema,
  ShiftStatusSchema,
  type PunchLog,
} from '../../../specs/030-staff-shift-attendance-log-history/contracts/attendance-history.ts';
import {
  groupAttendanceLogsByDay,
} from '../attendance-history-utils.ts';

/**
 * Helper to format date display with optional (Today) tag
 */
export function formatAttendanceDate(dateStr: string, referenceDate: Date = new Date()): string {
  const todayStr = referenceDate.toISOString().split('T')[0];
  if (dateStr === todayStr) {
    return `${dateStr} (Today)`;
  }
  return dateStr;
}

/**
 * Helper to sort punch logs in reverse chronological order
 */
export function sortAttendanceLogs(logs: PunchLog[]): PunchLog[] {
  return [...logs].sort((a, b) => {
    if (a.date !== b.date) {
      return b.date.localeCompare(a.date);
    }
    return (b.timeIn || '').localeCompare(a.timeIn || '');
  });
}

describe('STORY-5.3: Staff Shift Attendance Log History & Timesheet Tracking (SIAA-30)', () => {
  let store: PunchStore;

  beforeEach(() => {
    store = new PunchStore();
  });

  describe('Scenario 1: Attendance Log History Rendering', () => {
    it('provides required column fields for each record: Date, Staff Name, Time-In, Time-Out, Shift Duration, Status', () => {
      const state = store.getState();
      assert.ok(state.punchLogs.length > 0, 'Initial punch logs should not be empty');

      const expectedColumns = ['Date', 'Staff Name', 'Time-In', 'Time-Out', 'Shift Duration', 'Status'];
      assert.equal(expectedColumns.length, 6);

      for (const log of state.punchLogs) {
        assert.ok(log.date, 'Log must have date');
        assert.ok(log.staff, 'Log must have staff name');
        assert.ok(log.timeIn, 'Log must have time-in');
        assert.ok(log.timeOut, 'Log must have time-out');
        assert.ok(log.duration, 'Log must have duration');
        assert.ok(log.status, 'Log must have status');

        // Contract schema validation
        const parsed = PunchLogSchema.safeParse(log);
        assert.equal(parsed.success, true, `Log ${log.id} failed contract validation: ${parsed.error}`);
      }
    });
  });

  describe('Scenario 2: Dynamic Append on Shift Completion', () => {
    it('updates Time-Out with exact timestamp, computes final shift duration, and transitions status to Completed', () => {
      // Start in active shift
      store.clockIn('Mike Morales');
      const initialLogs = store.getState().punchLogs;
      assert.equal(initialLogs[0].status, 'On Shift');
      assert.equal(initialLogs[0].timeOut, '-- Active Shift --');

      // Advance timer
      for (let i = 0; i < 10; i++) {
        store.tickSecond();
      }

      // Execute clock-out
      const computedDuration = store.clockOut('Mike Morales');
      const updatedState = store.getState();

      assert.equal(updatedState.isShiftActive, false);
      assert.equal(updatedState.shiftStatus, 'completed');

      const finalizedShift = updatedState.punchLogs[0];
      assert.equal(finalizedShift.status, 'Completed');
      assert.notEqual(finalizedShift.timeOut, '-- Active Shift --');
      assert.match(finalizedShift.timeOut, /^\d{2}:\d{2}:\d{2}\s+(AM|PM)$/i);
      assert.match(finalizedShift.duration, /^\d{2}h \d{2}m$/);
      assert.equal(finalizedShift.duration, computedDuration);
    });
  });

  describe('Scenario 3: Active Shift Indication in History', () => {
    it('displays "-- Active Shift --" in time-out column and green "On Shift" badge while shift is running', () => {
      store.clockIn('Mike Morales');
      const state = store.getState();
      const activeLog = state.punchLogs.find((l) => l.status === 'On Shift');

      assert.ok(activeLog, 'Active shift log must exist when shift is active');
      assert.equal(activeLog.timeOut, '-- Active Shift --');
      assert.equal(activeLog.status, 'On Shift');
    });

    it('displays "-- Active Shift --" when starting a new shift via clockIn', () => {
      // Start a new shift from idle
      assert.equal(store.getState().isShiftActive, false);
      store.clockIn('Mike Morales', 'Terminal #01');
      const state = store.getState();

      assert.equal(state.isShiftActive, true);
      assert.equal(state.shiftStatus, 'on_shift');

      const newestLog = state.punchLogs[0];
      assert.equal(newestLog.timeOut, '-- Active Shift --');
      assert.equal(newestLog.status, 'On Shift');
      assert.equal(newestLog.staff, 'Mike Morales');
    });
  });

  describe('Scenario 4: Chronological Ordering & Multi-Day Persistence', () => {
    it('sorts shift records in reverse chronological order with newest shifts on top', () => {
      const sampleLogs: PunchLog[] = [
        {
          id: 'PUNCH-003',
          date: '2026-09-26',
          staff: 'Mike Morales',
          timeIn: '07:55:00 AM',
          timeOut: '05:00:20 PM',
          duration: '09h 05m',
          status: 'Completed',
        },
        {
          id: 'PUNCH-001',
          date: '2026-09-28',
          staff: 'Mike Morales',
          timeIn: '08:00:15 AM',
          timeOut: '-- Active Shift --',
          duration: '04h 12m',
          status: 'On Shift',
        },
        {
          id: 'PUNCH-002',
          date: '2026-09-27',
          staff: 'Mike Morales',
          timeIn: '08:02:10 AM',
          timeOut: '05:01:45 PM',
          duration: '08h 59m',
          status: 'Completed',
        },
      ];

      const sorted = sortAttendanceLogs(sampleLogs);
      assert.equal(sorted[0].id, 'PUNCH-001');
      assert.equal(sorted[0].date, '2026-09-28');
      assert.equal(sorted[1].id, 'PUNCH-002');
      assert.equal(sorted[1].date, '2026-09-27');
      assert.equal(sorted[2].id, 'PUNCH-003');
      assert.equal(sorted[2].date, '2026-09-26');
    });

    it('formats current calendar day as YYYY-MM-DD (Today)', () => {
      const fixedToday = new Date('2026-09-28T12:00:00Z');
      const todayFormatted = formatAttendanceDate('2026-09-28', fixedToday);
      const yesterdayFormatted = formatAttendanceDate('2026-09-27', fixedToday);

      assert.equal(todayFormatted, '2026-09-28 (Today)');
      assert.equal(yesterdayFormatted, '2026-09-27');
    });
  });

  describe('Contract and Type Safety Gates', () => {
    it('validates supported shift status values: On Shift, Completed, Break', () => {
      assert.equal(ShiftStatusSchema.safeParse('On Shift').success, true);
      assert.equal(ShiftStatusSchema.safeParse('Completed').success, true);
      assert.equal(ShiftStatusSchema.safeParse('Break').success, true);
      assert.equal(ShiftStatusSchema.safeParse('InvalidStatus').success, false);
    });
  });

  describe('Scenario 5: Deduplication of Duplicate & Orphaned Shift Logs', () => {
    it('deduplicates client phantom on-shift log when completed server log has same date & timeIn', () => {
      const store = new PunchStore();
      const currentLogs: DbPunchLog[] = [
        {
          id: 'PUNCH-1732842376',
          profileId: 'd0000000-0000-0000-0000-000000000003',
          date: '2026-11-29',
          staff: 'Dante Reyes',
          timeIn: '01:06:16 AM',
          timeOut: '-- Active Shift --',
          duration: '00h 00m',
          status: 'On Shift',
        },
      ];
      const recentServerLogs: DbPunchLog[] = [
        {
          id: 'uuid-dante-completed-123',
          profileId: 'd0000000-0000-0000-0000-000000000003',
          date: '2026-11-29',
          staff: 'Dante Reyes',
          timeIn: '01:06:16 AM',
          timeOut: '01:07:53 AM',
          duration: '00h 01m',
          status: 'Completed',
        },
      ];

      // @ts-expect-error testing private mergeRecentLogs
      const merged = store.mergeRecentLogs(currentLogs, recentServerLogs);

      assert.equal(merged.length, 1, 'Should deduplicate into a single row');
      assert.equal(merged[0].status, 'Completed', 'Completed status must prevail over phantom on-shift');
      assert.equal(merged[0].timeOut, '01:07:53 AM');
      assert.equal(merged[0].duration, '00h 01m');
    });

    it('auto-closes previous unclosed shifts when a new shift is clocked in', () => {
      const store = new PunchStore();
      store.clockIn('Dante Reyes', 'Terminal #01', 'd0000000-0000-0000-0000-000000000003');

      // Simulate a lingering unclosed shift from yesterday in punchLogs
      const stateWithOldShift = store.getState();
      stateWithOldShift.punchLogs.push({
        id: 'uuid-yesterday-open',
        profileId: 'd0000000-0000-0000-0000-000000000003',
        date: '2026-11-28',
        staff: 'Dante Reyes',
        timeIn: '02:27:17 AM',
        timeOut: '-- Active Shift --',
        duration: '00h 00m',
        status: 'On Shift',
      });

      // Clock out of current shift
      store.clockOut('Dante Reyes', 'd0000000-0000-0000-0000-000000000003');

      // Now clock in a new shift on 2026-11-29
      store.clockIn('Dante Reyes', 'Terminal #01', 'd0000000-0000-0000-0000-000000000003');

      const logs = store.getState().punchLogs;
      const yesterdayLog = logs.find((l) => l.date === '2026-11-28');
      assert.ok(yesterdayLog);
      assert.equal(yesterdayLog.status, 'Completed', 'Yesterday abandoned shift must be auto-closed');
      assert.notEqual(yesterdayLog.timeOut, '-- Active Shift --');
    });
  });

  describe('Scenario 6: Same-Day Shift Consolidation and Grouping (SIAA-125)', () => {
    it('consolidates multiple punches on the same day into 1 daily record with accumulated duration', () => {
      const logs: PunchLog[] = [
        {
          id: 'PUNCH-01',
          date: '2026-11-30',
          staff: 'Dante Reyes',
          timeIn: '12:06:57 AM',
          timeOut: '12:13:02 AM',
          duration: '00h 06m',
          status: 'Completed',
        },
        {
          id: 'PUNCH-02',
          date: '2026-11-30',
          staff: 'Dante Reyes',
          timeIn: '12:51:38 AM',
          timeOut: '12:52:04 AM',
          duration: '00h 01m',
          status: 'Completed',
        },
        {
          id: 'PUNCH-03',
          date: '2026-11-30',
          staff: 'Dante Reyes',
          timeIn: '12:52:40 AM',
          timeOut: '12:55:11 AM',
          duration: '00h 02m',
          status: 'Completed',
        },
        {
          id: 'PUNCH-04',
          date: '2026-11-30',
          staff: 'Dante Reyes',
          timeIn: '01:12:46 AM',
          timeOut: '01:13:01 AM',
          duration: '00h 01m',
          status: 'Completed',
        },
      ];

      const groups = groupAttendanceLogsByDay(logs, {
        referenceDate: new Date('2026-11-30T12:00:00Z'),
      });

      assert.equal(groups.length, 1, 'Should consolidate 4 logs on the same date into exactly 1 daily record');
      const day = groups[0];
      assert.equal(day.date, '2026-11-30');
      assert.equal(day.displayDate, '2026-11-30 (Today)');
      assert.equal(day.staffName, 'Dante Reyes');
      assert.equal(day.firstTimeIn, '12:06:57 AM', 'First time in must be earliest clock-in');
      assert.equal(day.lastTimeOut, '01:13:01 AM', 'Last time out must be latest clock-out');
      assert.equal(day.status, 'Completed');
      assert.equal(day.shifts.length, 4, 'Must retain all 4 session intervals');
      // 6m + 1m + 2m + 1m = 10m
      assert.equal(day.displayTotalDuration, '00h 10m');
    });

    it('handles ongoing active shift on top of prior completed shifts for the same day', () => {
      const logs: PunchLog[] = [
        {
          id: 'PUNCH-01',
          date: '2026-11-30',
          staff: 'Dante Reyes',
          timeIn: '12:06:57 AM',
          timeOut: '12:13:02 AM',
          duration: '00h 06m',
          status: 'Completed',
        },
        {
          id: 'PUNCH-ACTIVE',
          date: '2026-11-30',
          staff: 'Dante Reyes',
          timeIn: '05:36:21 AM',
          timeOut: '-- Active Shift --',
          duration: '02:29:26',
          status: 'On Shift',
        },
      ];

      const groups = groupAttendanceLogsByDay(logs, {
        isShiftActive: true,
        activeShiftId: 'PUNCH-ACTIVE',
        formattedTimer: '02:29:26',
        activeShiftSeconds: 8966, // 2h 29m 26s
        currentStaff: 'Dante Reyes',
        referenceDate: new Date('2026-11-30T12:00:00Z'),
      });

      assert.equal(groups.length, 1);
      const day = groups[0];
      assert.equal(day.isActive, true);
      assert.equal(day.status, 'On Shift');
      assert.equal(day.firstTimeIn, '12:06:57 AM');
      assert.equal(day.lastTimeOut, '-- Active Shift --');
      // Completed: 360s (6m) + Active: 8966s = 9326s -> 02:35:26
      assert.equal(day.totalDurationSeconds, 360 + 8966);
      assert.equal(day.displayTotalDuration, '02:35:26');
      assert.equal(day.shifts.length, 2);
      assert.equal(day.shifts[0].isActive, false);
      assert.equal(day.shifts[1].isActive, true);
    });

    it('groups multiple days and orders them newest date first', () => {
      const logs: PunchLog[] = [
        {
          id: 'DAY1-1',
          date: '2026-11-28',
          staff: 'Dante Reyes',
          timeIn: '08:00:00 AM',
          timeOut: '12:00:00 PM',
          duration: '04h 00m',
          status: 'Completed',
        },
        {
          id: 'DAY2-1',
          date: '2026-11-29',
          staff: 'Dante Reyes',
          timeIn: '08:00:00 AM',
          timeOut: '05:00:00 PM',
          duration: '09h 00m',
          status: 'Completed',
        },
        {
          id: 'DAY1-2',
          date: '2026-11-28',
          staff: 'Dante Reyes',
          timeIn: '01:00:00 PM',
          timeOut: '05:00:00 PM',
          duration: '04h 00m',
          status: 'Completed',
        },
      ];

      const groups = groupAttendanceLogsByDay(logs, {
        referenceDate: new Date('2026-11-29T12:00:00Z'),
      });

      assert.equal(groups.length, 2, 'Should group into 2 days');
      assert.equal(groups[0].date, '2026-11-29', 'Newest date must be first');
      assert.equal(groups[0].shifts.length, 1);
      assert.equal(groups[0].displayTotalDuration, '09h 00m');

      assert.equal(groups[1].date, '2026-11-28', 'Older date must follow');
      assert.equal(groups[1].shifts.length, 2);
      assert.equal(groups[1].displayTotalDuration, '08h 00m');
      assert.equal(groups[1].firstTimeIn, '08:00:00 AM');
      assert.equal(groups[1].lastTimeOut, '05:00:00 PM');
    });
  });
});
