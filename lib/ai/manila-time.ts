/**
 * SIAA-132: Asia/Manila (UTC+8, no DST) Date Range & Timestamp Utilities
 *
 * All daily sales summaries and shift queries MUST resolve "today", "yesterday",
 * "last_7_days", "this_month", and "custom" boundaries in Philippine Standard Time
 * (UTC+8) regardless of the host server's system timezone.
 */

export const MANILA_TIMEZONE = "Asia/Manila" as const;
export const MANILA_UTC_OFFSET_HOURS = 8;
export const MANILA_UTC_OFFSET_MS = MANILA_UTC_OFFSET_HOURS * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type ManilaDatePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "this_month"
  | "custom";

export interface ManilaDateRange {
  preset: ManilaDatePreset;
  timezone: typeof MANILA_TIMEZONE;
  startDateManila: string;
  endDateManila: string;
  startUtc: Date;
  endUtc: Date;
}

const VALID_PRESETS = new Set<string>([
  "today",
  "yesterday",
  "last_7_days",
  "this_month",
  "custom",
]);

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function getManilaCalendarParts(date: Date): {
  year: number;
  month: number;
  day: number;
} {
  const shifted = new Date(date.getTime() + MANILA_UTC_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function manilaStartOfDayUtc(year: number, month: number, day: number): Date {
  const utcMidnight = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  return new Date(utcMidnight - MANILA_UTC_OFFSET_MS);
}

function manilaEndOfDayUtc(year: number, month: number, day: number): Date {
  const utcEnd = Date.UTC(year, month - 1, day, 23, 59, 59, 999);
  return new Date(utcEnd - MANILA_UTC_OFFSET_MS);
}

function parseIsoDate(
  raw: string | undefined
): { year: number; month: number; day: number } | null {
  if (typeof raw !== "string") {
    return null;
  }
  const match = ISO_DATE_PATTERN.exec(raw.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function normalizePreset(raw: unknown): ManilaDatePreset {
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase();
    if (VALID_PRESETS.has(lower)) {
      return lower as ManilaDatePreset;
    }
  }
  return "today";
}

/**
 * Resolves a Manila (UTC+8) date preset or custom YYYY-MM-DD range into
 * exact UTC `gte`/`lte` Date bounds suitable for Prisma `Timestamptz` queries.
 */
export function resolveManilaDateRange(params?: {
  preset?: unknown;
  startDate?: string;
  endDate?: string;
  now?: Date;
}): ManilaDateRange {
  const now = params?.now ?? new Date();
  const today = getManilaCalendarParts(now);
  const preset = normalizePreset(params?.preset);

  if (preset === "custom" || params?.startDate || params?.endDate) {
    const parsedStart = parseIsoDate(params?.startDate) ?? today;
    const parsedEnd = parseIsoDate(params?.endDate) ?? parsedStart;
    const startUtc = manilaStartOfDayUtc(
      parsedStart.year,
      parsedStart.month,
      parsedStart.day
    );
    const endUtc = manilaEndOfDayUtc(
      parsedEnd.year,
      parsedEnd.month,
      parsedEnd.day
    );
    const orderedStart = startUtc <= endUtc ? parsedStart : parsedEnd;
    const orderedEnd = startUtc <= endUtc ? parsedEnd : parsedStart;

    return {
      preset: "custom",
      timezone: MANILA_TIMEZONE,
      startDateManila: formatYmd(
        orderedStart.year,
        orderedStart.month,
        orderedStart.day
      ),
      endDateManila: formatYmd(
        orderedEnd.year,
        orderedEnd.month,
        orderedEnd.day
      ),
      startUtc: manilaStartOfDayUtc(
        orderedStart.year,
        orderedStart.month,
        orderedStart.day
      ),
      endUtc: manilaEndOfDayUtc(
        orderedEnd.year,
        orderedEnd.month,
        orderedEnd.day
      ),
    };
  }

  if (preset === "yesterday") {
    const yest = getManilaCalendarParts(new Date(now.getTime() - MS_PER_DAY));
    return {
      preset: "yesterday",
      timezone: MANILA_TIMEZONE,
      startDateManila: formatYmd(yest.year, yest.month, yest.day),
      endDateManila: formatYmd(yest.year, yest.month, yest.day),
      startUtc: manilaStartOfDayUtc(yest.year, yest.month, yest.day),
      endUtc: manilaEndOfDayUtc(yest.year, yest.month, yest.day),
    };
  }

  if (preset === "last_7_days") {
    const start = getManilaCalendarParts(
      new Date(now.getTime() - 6 * MS_PER_DAY)
    );
    return {
      preset: "last_7_days",
      timezone: MANILA_TIMEZONE,
      startDateManila: formatYmd(start.year, start.month, start.day),
      endDateManila: formatYmd(today.year, today.month, today.day),
      startUtc: manilaStartOfDayUtc(start.year, start.month, start.day),
      endUtc: manilaEndOfDayUtc(today.year, today.month, today.day),
    };
  }

  if (preset === "this_month") {
    return {
      preset: "this_month",
      timezone: MANILA_TIMEZONE,
      startDateManila: formatYmd(today.year, today.month, 1),
      endDateManila: formatYmd(today.year, today.month, today.day),
      startUtc: manilaStartOfDayUtc(today.year, today.month, 1),
      endUtc: manilaEndOfDayUtc(today.year, today.month, today.day),
    };
  }

  return {
    preset: "today",
    timezone: MANILA_TIMEZONE,
    startDateManila: formatYmd(today.year, today.month, today.day),
    endDateManila: formatYmd(today.year, today.month, today.day),
    startUtc: manilaStartOfDayUtc(today.year, today.month, today.day),
    endUtc: manilaEndOfDayUtc(today.year, today.month, today.day),
  };
}

export type ManilaTimestampInput = Date | string | null | undefined;

/**
 * Formats a Date or ISO timestamp string into an unambiguous ISO-8601 +08:00
 * Manila timestamp string (e.g., "2026-12-07T08:15:00+08:00").
 */
export function formatManilaTimestamp(
  value: ManilaTimestampInput
): string | null {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const shifted = new Date(date.getTime() + MANILA_UTC_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = pad2(shifted.getUTCMonth() + 1);
  const d = pad2(shifted.getUTCDate());
  const hh = pad2(shifted.getUTCHours());
  const mm = pad2(shifted.getUTCMinutes());
  const ss = pad2(shifted.getUTCSeconds());
  return `${y}-${m}-${d}T${hh}:${mm}:${ss}+08:00`;
}

/**
 * Formats a Date or ISO timestamp string as a YYYY-MM-DD calendar date in
 * Asia/Manila (UTC+8), regardless of the host server's or browser's timezone.
 */
export function formatManilaYmd(
  value: ManilaTimestampInput
): string | null {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const { year, month, day } = getManilaCalendarParts(date);
  return formatYmd(year, month, day);
}

/**
 * Formats a Date or ISO timestamp string as 12-hour wall-clock time with AM/PM
 * in Asia/Manila (UTC+8) (e.g., "01:54:45 AM"), regardless of server timezone.
 */
export function formatManilaWallClockTime(
  value: ManilaTimestampInput
): string | null {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const shifted = new Date(date.getTime() + MANILA_UTC_OFFSET_MS);
  const hours24 = shifted.getUTCHours();
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const mm = pad2(shifted.getUTCMinutes());
  const ss = pad2(shifted.getUTCSeconds());
  return `${pad2(hours12)}:${mm}:${ss} ${period}`;
}
