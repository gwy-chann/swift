import type {
  AdminStaffShift,
  AttendanceFilterState,
  AttendanceSummaryMetrics,
  DatePreset,
} from '../types/logs.ts';
import { formatManilaWallClockTime, formatManilaYmd } from '../ai/manila-time.ts';

/**
 * Formats a duration in seconds to "HHh MMm" (e.g., 28800 -> "08h 00m").
 */
export function formatSecondsToDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0 || Number.isNaN(seconds)) {
    return '00h 00m';
  }
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

/**
 * Formats break duration in seconds for attendance ledger display (SIAA-122).
 * Returns formatted "HHh MMm" (e.g. "00h 45m").
 * For shifts with zero or null breaks when not actively on break, returns placeholder "—".
 * When actively on break (isOnBreak = true), returns formatted duration (e.g. "00h 00m" minimum).
 */
export function formatBreakDuration(
  seconds: number | null | undefined,
  isOnBreak: boolean = false
): string {
  if (isOnBreak) {
    if (seconds === null || seconds === undefined || seconds <= 0 || Number.isNaN(seconds)) {
      return '00h 00m';
    }
    return formatSecondsToDuration(seconds);
  }

  if (seconds === null || seconds === undefined || seconds <= 0 || Number.isNaN(seconds)) {
    return '—';
  }

  return formatSecondsToDuration(seconds);
}

/**
 * Computes elapsed break seconds, taking into account previously completed break duration
 * plus any active in-progress break since the latest break_start timestamp (SIAA-122).
 */
export function computeElapsedBreakSeconds(
  accumulatedBreakSeconds: number = 0,
  lastBreakStartIso?: string | null,
  referenceNowMs: number = Date.now()
): number {
  const safeAccumulated = Math.max(0, accumulatedBreakSeconds || 0);
  if (!lastBreakStartIso) return safeAccumulated;
  const startMs = new Date(lastBreakStartIso).getTime();
  if (Number.isNaN(startMs)) return safeAccumulated;
  const elapsedMs = Math.max(0, referenceNowMs - startMs);
  return safeAccumulated + Math.floor(elapsedMs / 1000);
}

/**
 * Computes elapsed seconds between clockIn and clockOut (or current time if open).
 * Safely handles midnight crossing via absolute epoch millisecond math.
 */
export function computeElapsedShiftSeconds(
  clockInIso: string,
  clockOutIso?: string | null,
  breakSeconds: number = 0,
  referenceNowMs: number = Date.now()
): number {
  const inMs = new Date(clockInIso).getTime();
  if (Number.isNaN(inMs)) return 0;

  const outMs = clockOutIso ? new Date(clockOutIso).getTime() : referenceNowMs;
  if (Number.isNaN(outMs)) return 0;

  const elapsedMs = Math.max(0, outMs - inMs);
  const rawSeconds = Math.floor(elapsedMs / 1000);
  return Math.max(0, rawSeconds - Math.max(0, breakSeconds));
}

/**
 * Formats an ISO UTC timestamp to 12-hour Asia/Manila (UTC+8) time format with AM/PM (e.g. "08:30:00 AM").
 */
export function formatWallClockTime(iso: string | null | undefined): string {
  return formatManilaWallClockTime(iso) ?? '—';
}

/**
 * Formats an ISO UTC timestamp to YYYY-MM-DD in Asia/Manila (UTC+8) and checks if it matches today.
 */
export function formatShiftDate(
  iso: string,
  referenceDate: Date = new Date()
): { dateStr: string; isToday: boolean } {
  const dateStr = formatManilaYmd(iso);
  if (!dateStr) {
    return { dateStr: '—', isToday: false };
  }

  const todayStr = formatManilaYmd(referenceDate) ?? '';

  return {
    dateStr,
    isToday: dateStr === todayStr,
  };
}

/**
 * Returns true if shift duration exceeds 16 continuous hours (57,600s).
 */
export function isExtendedShift(seconds: number): boolean {
  return seconds > 16 * 3600;
}

function isWithinCustomDateRange(
  shiftDateStr: string,
  customStart?: string,
  customEnd?: string
): boolean {
  if (customStart && shiftDateStr < customStart) return false;
  if (customEnd && shiftDateStr > customEnd) return false;
  return true;
}

function getDayStartTimestamp(today: Date, offsetDays: number): number {
  const targetDate = new Date(today);
  targetDate.setDate(targetDate.getDate() - offsetDays);
  return targetDate.getTime();
}

/**
 * Determines whether a given shift date string (YYYY-MM-DD) falls within a date preset.
 */
export function isDateWithinPreset(
  shiftDateStr: string,
  preset: DatePreset,
  customStart?: string,
  customEnd?: string,
  referenceNow: Date = new Date()
): boolean {
  if (preset === 'all') return true;

  if (preset === 'custom') {
    return isWithinCustomDateRange(shiftDateStr, customStart, customEnd);
  }

  const shiftDate = new Date(`${shiftDateStr}T00:00:00Z`);
  if (Number.isNaN(shiftDate.getTime())) return false;

  const todayYmd = formatManilaYmd(referenceNow) ?? referenceNow.toISOString().slice(0, 10);
  const today = new Date(`${todayYmd}T00:00:00Z`);
  const todayTime = today.getTime();
  const shiftTime = shiftDate.getTime();

  if (preset === 'today') {
    return shiftTime === todayTime;
  }

  if (preset === 'yesterday') {
    return shiftTime === getDayStartTimestamp(today, 1);
  }

  if (preset === 'last_7_days') {
    return shiftTime >= getDayStartTimestamp(today, 6) && shiftTime <= todayTime;
  }

  if (preset === 'last_30_days') {
    return shiftTime >= getDayStartTimestamp(today, 29) && shiftTime <= todayTime;
  }

  return true;
}

/**
 * Filters a list of AdminStaffShift records against an AttendanceFilterState.
 */
export function filterAdminShifts(
  shifts: AdminStaffShift[],
  filterState: AttendanceFilterState,
  referenceNow: Date = new Date()
): AdminStaffShift[] {
  return shifts.filter((shift) => {
    // 1. Text Search Query
    if (filterState.searchQuery && filterState.searchQuery.trim() !== '') {
      const q = filterState.searchQuery.toLowerCase().trim();
      const nameMatch = shift.staffName.toLowerCase().includes(q);
      const roleMatch = (shift.staffRole || '').toLowerCase().includes(q);
      const terminalMatch = shift.terminalId.toLowerCase().includes(q);
      if (!nameMatch && !roleMatch && !terminalMatch) {
        return false;
      }
    }

    // 2. Status Filter
    if (filterState.statusFilter && filterState.statusFilter !== 'all') {
      if (shift.status !== filterState.statusFilter) {
        return false;
      }
    }

    // 3. Specific Staff Selection
    if (filterState.selectedStaffId && filterState.selectedStaffId !== 'all') {
      if (shift.profileId !== filterState.selectedStaffId) {
        return false;
      }
    }

    // 4. Date Preset / Range Filter
    return isDateWithinPreset(
      shift.date,
      filterState.datePreset,
      filterState.startDate,
      filterState.endDate,
      referenceNow
    );
  });
}

/**
 * Computes high-level AttendanceSummaryMetrics from a set of shifts.
 */
export function computeAttendanceMetrics(
  shifts: AdminStaffShift[],
  referenceDate: Date = new Date()
): AttendanceSummaryMetrics {
  let currentlyOnShift = 0;
  let currentlyOnBreak = 0;
  let shiftsCompletedToday = 0;
  let totalTodaySeconds = 0;

  const todayPart = formatManilaYmd(referenceDate) ?? referenceDate.toISOString().slice(0, 10);

  for (const shift of shifts) {
    if (shift.status === 'on_shift') {
      currentlyOnShift += 1;
    } else if (shift.status === 'break') {
      currentlyOnBreak += 1;
    }

    const isTodayShift = shift.date === todayPart || shift.isToday;

    if (isTodayShift) {
      if (shift.status === 'completed') {
        shiftsCompletedToday += 1;
      }
      totalTodaySeconds += shift.durationSeconds || 0;
    }
  }

  return {
    currentlyOnShift,
    currentlyOnBreak,
    shiftsCompletedToday,
    totalHoursLoggedToday: formatSecondsToDuration(totalTodaySeconds),
    totalRecordsCount: shifts.length,
  };
}
