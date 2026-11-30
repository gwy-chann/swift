import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBreakDuration,
  computeElapsedBreakSeconds,
  formatSecondsToDuration,
} from '../attendance-utils.ts';
import { MOCK_ADMIN_SHIFTS } from '../mock-data/attendance-mock.ts';
import { getAdminStaffAttendanceAction } from '../attendance-actions.ts';
import type { AdminStaffShift } from '../../types/logs.ts';

describe('Staff Attendance Ledger Break Duration (SIAA-122 Acceptance Scenarios)', () => {
  describe('Scenario 1: Break Duration Column Structure & Attributes', () => {
    it('ensures every shift record contains breakDuration and breakDurationSeconds', () => {
      for (const shift of MOCK_ADMIN_SHIFTS) {
        assert.ok('breakDuration' in shift, `Shift ${shift.id} must have breakDuration`);
        assert.ok('breakDurationSeconds' in shift, `Shift ${shift.id} must have breakDurationSeconds`);
        assert.equal(typeof shift.breakDuration, 'string');
        assert.equal(typeof shift.breakDurationSeconds, 'number');
      }
    });

    it('ensures server action getAdminStaffAttendanceAction exposes break fields', async () => {
      const res = await getAdminStaffAttendanceAction();
      assert.equal(res.success, true);
      assert.ok(res.shifts.length > 0);

      for (const shift of res.shifts) {
        assert.ok(shift.breakDuration !== undefined, 'breakDuration must be defined');
        assert.ok(shift.breakDurationSeconds !== undefined, 'breakDurationSeconds must be defined');
      }
    });
  });

  describe('Scenario 2: Shift with Completed Breaks', () => {
    it('displays formatted cumulative duration for shifts with completed breaks', () => {
      // 45 minutes = 2700s
      assert.equal(formatBreakDuration(2700, false), '00h 45m');
      // 1 hour = 3600s
      assert.equal(formatBreakDuration(3600, false), '01h 00m');
      // 30 minutes = 1800s
      assert.equal(formatBreakDuration(1800, false), '00h 30m');
      // 15 minutes = 900s
      assert.equal(formatBreakDuration(900, false), '00h 15m');
    });

    it('verifies completed mock shifts with breaks have valid formatted strings', () => {
      const completedWithBreaks = MOCK_ADMIN_SHIFTS.filter(
        (s) => s.status === 'completed' && s.breakDurationSeconds > 0
      );
      assert.ok(completedWithBreaks.length > 0, 'Must have mock shifts completed with breaks');

      for (const s of completedWithBreaks) {
        assert.match(s.breakDuration, /^\d{2}h \d{2}m$/, 'Break duration must match "HHh MMm"');
        assert.notEqual(s.breakDuration, '—');
      }
    });
  });

  describe('Scenario 3: Shift Without Breaks', () => {
    it('displays placeholder "—" for shifts without breaks', () => {
      assert.equal(formatBreakDuration(0, false), '—');
      assert.equal(formatBreakDuration(null, false), '—');
      assert.equal(formatBreakDuration(undefined, false), '—');
    });

    it('verifies mock shifts with zero breaks render placeholder "—"', () => {
      const shiftsWithoutBreaks = MOCK_ADMIN_SHIFTS.filter(
        (s) => s.status === 'completed' && s.breakDurationSeconds === 0
      );
      assert.ok(shiftsWithoutBreaks.length > 0, 'Must have completed shifts without breaks');

      for (const s of shiftsWithoutBreaks) {
        assert.equal(s.breakDuration, '—');
        assert.equal(s.breakDurationSeconds, 0);
      }
    });
  });

  describe('Scenario 4: Active In-Progress Break Highlight', () => {
    it('returns formatted break duration when shift is actively on break', () => {
      // When isOnBreak is true, 0 seconds formats as "00h 00m" instead of placeholder
      assert.equal(formatBreakDuration(0, true), '00h 00m');
      // 45 minutes of active break
      assert.equal(formatBreakDuration(2700, true), '00h 45m');
    });

    it('computes ongoing elapsed break seconds accurately with reference time', () => {
      const breakStart = '2026-10-25T12:00:00.000Z';
      const refNow = new Date('2026-10-25T12:30:00.000Z').getTime(); // 30 mins elapsed
      const totalSeconds = computeElapsedBreakSeconds(0, breakStart, refNow);
      assert.equal(totalSeconds, 1800);
      assert.equal(formatSecondsToDuration(totalSeconds), '00h 30m');
    });

    it('verifies mock shift currently on break has active breakDuration', () => {
      const activeBreakShift = MOCK_ADMIN_SHIFTS.find((s) => s.status === 'break');
      assert.ok(activeBreakShift, 'Must have at least one shift with status = break');
      assert.equal(activeBreakShift.status, 'break');
      assert.ok(activeBreakShift.breakDurationSeconds > 0);
      assert.match(activeBreakShift.breakDuration, /^\d{2}h \d{2}m$/);
    });
  });
});
