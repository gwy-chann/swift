import type { PunchLog } from '../types/logs.ts';
import { normalizeProfileId } from './constants.ts';
import { MOCK_STAFF_PROFILES } from '../mock-data/users.ts';

export interface DailyAttendanceShift {
  log: PunchLog;
  isActive: boolean;
  displayStaffName: string;
  displayTimeIn: string;
  displayTimeOut: string;
  displayDuration: string;
  displayStatus: string;
  seconds: number;
}

export interface DailyAttendanceGroup {
  date: string;
  displayDate: string;
  staffName: string;
  firstTimeIn: string;
  lastTimeOut: string;
  totalDurationSeconds: number;
  displayTotalDuration: string;
  status: string;
  isActive: boolean;
  shifts: DailyAttendanceShift[];
}

export function formatDisplayDate(dateStr: string, referenceDate: Date = new Date()): string {
  if (!dateStr) return '—';
  const todayIso = referenceDate.toISOString().split('T')[0];
  if (dateStr === todayIso) {
    return `${dateStr} (Today)`;
  }
  return dateStr;
}

export function parseTimeToSeconds(timeStr?: string): number | null {
  if (!timeStr || timeStr === '—' || timeStr === '-' || timeStr.includes('-- Active Shift --')) {
    return null;
  }
  const clean = timeStr.trim();

  // Check 12-hour AM/PM format: e.g. "12:06:57 AM" or "05:36:21 PM" or "8:00 AM"
  const match12 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(clean);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const seconds = match12[3] ? parseInt(match12[3], 10) : 0;
    const isPm = match12[4].toUpperCase() === 'PM';
    if (isPm && hours < 12) hours += 12;
    if (!isPm && hours === 12) hours = 0;
    return hours * 3600 + minutes * 60 + seconds;
  }

  // Check 24-hour format: e.g. "13:30:00" or "05:36:21"
  const match24 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(clean);
  if (match24) {
    const hours = parseInt(match24[1], 10);
    const minutes = parseInt(match24[2], 10);
    const seconds = match24[3] ? parseInt(match24[3], 10) : 0;
    return hours * 3600 + minutes * 60 + seconds;
  }

  // Check ISO string
  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.getHours() * 3600 + parsed.getMinutes() * 60 + parsed.getSeconds();
  }

  return null;
}

export function parseDurationSeconds(
  duration?: string,
  timeIn?: string,
  timeOut?: string
): number {
  if (duration && duration !== '—' && duration !== '-' && duration !== '00h 00m') {
    const matchHm = /^(\d+)h\s*(\d+)m$/i.exec(duration.trim());
    if (matchHm) {
      return parseInt(matchHm[1], 10) * 3600 + parseInt(matchHm[2], 10) * 60;
    }
    const matchHms = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(duration.trim());
    if (matchHms) {
      return (
        parseInt(matchHms[1], 10) * 3600 +
        parseInt(matchHms[2], 10) * 60 +
        (matchHms[3] ? parseInt(matchHms[3], 10) : 0)
      );
    }
  }

  const inSec = parseTimeToSeconds(timeIn);
  const outSec = parseTimeToSeconds(timeOut);
  if (inSec !== null && outSec !== null && outSec >= inSec) {
    return outSec - inSec;
  }

  return 0;
}

export function formatShiftDurationTimer(seconds: number): string {
  if (seconds < 0 || Number.isNaN(seconds)) return '00:00:00';
  const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function formatDurationToHoursMinutes(seconds: number): string {
  if (seconds <= 0 || Number.isNaN(seconds)) return '00h 00m';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

export function formatDisplayTime(timeStr?: string, dateStr?: string): string {
  if (!timeStr || timeStr === '—' || timeStr.includes('-- Active Shift --')) {
    return timeStr || '—';
  }
  if (/\b(AM|PM)\b/i.test(timeStr)) {
    return timeStr;
  }

  const match24 = new RegExp(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/).exec(timeStr);
  if (match24) {
    try {
      const baseDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : new Date().toISOString().split('T')[0];
      const hh = match24[1].padStart(2, '0');
      const mm = match24[2];
      const ss = match24[3] || '00';
      const d = new Date(`${baseDate}T${hh}:${mm}:${ss}Z`);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        });
      }
    } catch {
      // Fallback below
    }
  }

  const parsedDate = new Date(timeStr);
  if (!Number.isNaN(parsedDate.getTime())) {
    return parsedDate.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }

  return timeStr;
}

export function resolveDisplayStatus(isActive: boolean, status?: string): string {
  if (isActive) {
    return status === 'on_shift' ? 'On Shift' : (status || 'On Shift');
  }
  const isOngoing = status === 'On Shift' || status === 'on_shift' || status === 'Break' || status === 'break';
  if (isOngoing) {
    return 'Completed';
  }
  return status || 'Completed';
}

export function resolveDisplayTimeOut(isActive: boolean, timeOut?: string, date?: string): string {
  if (isActive) {
    return '-- Active Shift --';
  }
  if (!timeOut || timeOut === '-- Active Shift --' || timeOut === '—' || timeOut === '-') {
    return '—';
  }
  return formatDisplayTime(timeOut, date);
}

export function resolveDisplayDuration(
  isActive: boolean,
  formattedTimer: string,
  duration?: string,
  calculatedSeconds: number = 0
): string {
  if (isActive) {
    return formattedTimer;
  }
  if (duration && duration !== '—' && duration !== '-' && duration !== '00h 00m') {
    return duration;
  }
  if (calculatedSeconds > 0) {
    return formatDurationToHoursMinutes(calculatedSeconds);
  }
  return '—';
}

function matchesProfileOrStaff(
  log: PunchLog,
  currentStaff?: string,
  currentProfileId?: string,
  profileName?: string,
  canonicalCurrent?: string
): boolean {
  if (!currentStaff && !currentProfileId) return true;
  const currentName = currentStaff?.trim().toLowerCase();
  const logStaff = log.staff?.trim().toLowerCase();
  const isCashierLegacy = logStaff === 'swift fast-lane cashier';
  const matchesStaffName = Boolean(
    logStaff && (
      (currentName && (logStaff === currentName || (isCashierLegacy && currentName === 'mike morales'))) ||
      (profileName && (logStaff === profileName || (isCashierLegacy && profileName === 'mike morales')))
    )
  );
  const matchesProfileId = Boolean(
    currentProfileId &&
      log.profileId &&
      (log.profileId === currentProfileId || (canonicalCurrent && log.profileId === canonicalCurrent))
  );
  return matchesStaffName || matchesProfileId;
}

export function filterUserAttendanceLogs(
  raw: PunchLog[],
  currentStaff?: string,
  currentProfileId?: string
): PunchLog[] {
  const canonicalCurrent = normalizeProfileId(currentProfileId);
  const matchedProfile = MOCK_STAFF_PROFILES.find(
    (p) => p.id === currentProfileId || (canonicalCurrent && p.id === canonicalCurrent)
  );
  const profileName = matchedProfile?.name?.trim().toLowerCase();

  const myLogs = raw.filter((log) => {
    const isCompleted = log.status?.toLowerCase() === 'completed';
    const isInstantSameTime = Boolean(log.timeIn && log.timeOut && log.timeIn === log.timeOut);
    const hasNoRealDuration = !log.duration || log.duration === '—' || log.duration === '-' || log.duration === '00h 00m';
    if (isCompleted && isInstantSameTime && hasNoRealDuration) {
      return false;
    }
    return matchesProfileOrStaff(log, currentStaff, currentProfileId, profileName, canonicalCurrent);
  });

  const dedupedMap = new Map<string, PunchLog>();
  for (const log of myLogs) {
    const timeInDisplay = formatDisplayTime(log.timeIn, log.date);
    const staffKey = (log.profileId || log.staff || '').trim().toLowerCase();
    const key = `${staffKey}_${log.date}_${timeInDisplay}`;
    const existing = dedupedMap.get(key);
    if (!existing) {
      dedupedMap.set(key, log);
    } else {
      const logCompleted = log.status?.toLowerCase() === 'completed';
      const existingCompleted = existing.status?.toLowerCase() === 'completed';
      if (logCompleted && !existingCompleted) {
        dedupedMap.set(key, log);
      }
    }
  }
  return Array.from(dedupedMap.values());
}

function resolveStaffName(log: PunchLog, currentStaff?: string): string {
  const isCashierLog =
    log.staff === 'SWIFT Fast-Lane Cashier' ||
    ((log.profileId === 'c0000000-0000-0000-0000-000000000002' ||
      log.profileId === '00000000-0000-0000-0000-000000000002') &&
      (!log.staff || log.staff === 'Staff Member' || log.staff === 'SWIFT Fast-Lane Cashier'));
  return isCashierLog ? (currentStaff || 'Mike Morales') : (log.staff || currentStaff || 'Staff Member');
}

function checkIsShiftActive(
  log: PunchLog,
  isShiftActive: boolean,
  activeShiftId: string | null
): boolean {
  if (!isShiftActive) return false;
  const isOngoingStatus =
    log.status === 'On Shift' || log.status === 'on_shift' || log.status === 'Break' || log.status === 'break';
  if (!isOngoingStatus) return false;
  return Boolean(activeShiftId ? log.id === activeShiftId : log.timeOut === '-- Active Shift --');
}

function buildDailyDurationDisplay(dayHasActive: boolean, dayTotalSeconds: number): string {
  if (dayHasActive) {
    return formatShiftDurationTimer(dayTotalSeconds);
  }
  if (dayTotalSeconds > 0) {
    return formatDurationToHoursMinutes(dayTotalSeconds);
  }
  return '—';
}

function processDayShifts(
  sortedShifts: PunchLog[],
  options: {
    isShiftActive: boolean;
    activeShiftId: string | null;
    activeShiftSeconds: number;
    formattedTimer: string;
    currentStaff?: string;
  }
): {
  sessionShifts: DailyAttendanceShift[];
  dayHasActive: boolean;
  dayTotalSeconds: number;
  overallStatus: string;
  primaryStaffName: string;
} {
  let dayHasActive = false;
  let dayTotalSeconds = 0;
  let overallStatus = 'Completed';
  let primaryStaffName = options.currentStaff || '';

  const sessionShifts: DailyAttendanceShift[] = sortedShifts.map((log) => {
    const isLogActive = checkIsShiftActive(log, options.isShiftActive, options.activeShiftId);

    if (isLogActive) {
      dayHasActive = true;
      overallStatus = log.status?.toLowerCase() === 'break' ? 'Break' : 'On Shift';
    }

    const displayStaffName = resolveStaffName(log, options.currentStaff);
    if (!primaryStaffName && displayStaffName) {
      primaryStaffName = displayStaffName;
    }

    const calculatedSeconds = isLogActive
      ? Math.max(0, options.activeShiftSeconds)
      : parseDurationSeconds(log.duration, log.timeIn, log.timeOut);

    dayTotalSeconds += calculatedSeconds;

    return {
      log,
      isActive: isLogActive,
      displayStaffName,
      displayTimeIn: formatDisplayTime(log.timeIn, log.date),
      displayTimeOut: resolveDisplayTimeOut(isLogActive, log.timeOut, log.date),
      displayDuration: resolveDisplayDuration(isLogActive, options.formattedTimer, log.duration, calculatedSeconds),
      displayStatus: resolveDisplayStatus(isLogActive, log.status),
      seconds: calculatedSeconds,
    };
  });

  return { sessionShifts, dayHasActive, dayTotalSeconds, overallStatus, primaryStaffName };
}

export interface GroupAttendanceOptions {
  isShiftActive?: boolean;
  activeShiftId?: string | null;
  formattedTimer?: string;
  activeShiftSeconds?: number;
  currentStaff?: string;
  referenceDate?: Date;
}

/**
 * Groups raw or filtered punch logs by calendar day, consolidating multiple same-day
 * shifts into a single consolidated daily record while preserving individual session items.
 */
export function groupAttendanceLogsByDay(
  logs: PunchLog[],
  options: GroupAttendanceOptions = {}
): DailyAttendanceGroup[] {
  const {
    isShiftActive = false,
    activeShiftId = null,
    formattedTimer = '00:00:00',
    activeShiftSeconds = 0,
    currentStaff,
    referenceDate = new Date(),
  } = options;

  // Group logs by date
  const groupsByDate = new Map<string, PunchLog[]>();
  for (const log of logs) {
    if (!log.date) continue;
    const existing = groupsByDate.get(log.date);
    if (!existing) {
      groupsByDate.set(log.date, [log]);
    } else {
      existing.push(log);
    }
  }

  const result: DailyAttendanceGroup[] = [];

  for (const [date, dayLogs] of groupsByDate.entries()) {
    // Sort shifts for this day chronologically (earliest first)
    const sortedShifts = [...dayLogs].sort((a, b) => {
      const aSec = parseTimeToSeconds(a.timeIn) ?? 0;
      const bSec = parseTimeToSeconds(b.timeIn) ?? 0;
      if (aSec !== bSec) return aSec - bSec;
      return (a.timeIn || '').localeCompare(b.timeIn || '');
    });

    const {
      sessionShifts,
      dayHasActive,
      dayTotalSeconds,
      overallStatus,
      primaryStaffName,
    } = processDayShifts(sortedShifts, {
      isShiftActive,
      activeShiftId,
      activeShiftSeconds,
      formattedTimer,
      currentStaff,
    });

    const firstTimeIn = sessionShifts.length > 0 ? sessionShifts[0].displayTimeIn : '—';

    let lastTimeOut = '—';
    if (dayHasActive) {
      lastTimeOut = '-- Active Shift --';
    } else if (sessionShifts.length > 0) {
      const lastShift = sessionShifts[sessionShifts.length - 1];
      lastTimeOut = lastShift.displayTimeOut;
    }

    result.push({
      date,
      displayDate: formatDisplayDate(date, referenceDate),
      staffName: primaryStaffName || (sessionShifts[0]?.displayStaffName ?? 'Staff Member'),
      firstTimeIn,
      lastTimeOut,
      totalDurationSeconds: dayTotalSeconds,
      displayTotalDuration: buildDailyDurationDisplay(dayHasActive, dayTotalSeconds),
      status: overallStatus,
      isActive: dayHasActive,
      shifts: sessionShifts,
    });
  }

  // Sort dates in reverse chronological order (newest date on top)
  return result.sort((a, b) => b.date.localeCompare(a.date));
}
