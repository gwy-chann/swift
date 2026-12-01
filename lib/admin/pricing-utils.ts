/**
 * Pure calculation helper to compute dynamic time-pro-rated workshop labor charge.
 * Formula: round((minutes / 60) * hourlyRate, 2)
 */
export function calculateProRatedLaborCharge(
  durationMinutes: number,
  hourlyRate: number
): number {
  if (durationMinutes <= 0 || hourlyRate <= 0) {
    return 0;
  }
  const hours = durationMinutes / 60;
  return Math.round(hours * hourlyRate * 100) / 100;
}

export interface BenchmarkSuggestion {
  minutes: number;
  hourlyRate: number;
  suggestedFee: number;
  formattedDuration: string;
}

/**
 * Parses common workshop duration strings into positive integer minutes.
 * Supports: "45m", "45 mins", "1.5h", "1.5 hrs", "1h 30m", "2 hrs 15 mins", or plain "30".
 */
export function parseDurationToMinutes(duration: string): number | null {
  const normalized = duration.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  // Reject negative inputs early
  if (normalized.startsWith('-')) {
    return null;
  }

  // Compound format: e.g. "1h 30m", "2 hrs 15 mins"
  const compoundMatch = /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s+(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)$/.exec(
    normalized
  );
  if (compoundMatch) {
    const hours = Number.parseFloat(compoundMatch[1]);
    const mins = Number.parseFloat(compoundMatch[2]);
    const total = Math.round(hours * 60 + mins);
    return total > 0 ? total : null;
  }

  // Hours only: e.g. "1h", "1.5 hrs", "2 hours"
  const hoursMatch = /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)$/.exec(normalized);
  if (hoursMatch) {
    const total = Math.round(Number.parseFloat(hoursMatch[1]) * 60);
    return total > 0 ? total : null;
  }

  // Minutes only (or plain number): e.g. "45m", "45 mins", "30"
  const minsMatch = /^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)?$/.exec(normalized);
  if (minsMatch) {
    const total = Math.round(Number.parseFloat(minsMatch[1]));
    return total > 0 ? total : null;
  }

  return null;
}

/**
 * Formats integer minutes into a compact display label.
 * e.g. 45 -> "45m", 60 -> "60m (1h)", 90 -> "90m (1.5h)".
 */
export function formatMinutesLabel(minutes: number): string {
  if (minutes <= 0) {
    return '0m';
  }
  if (minutes >= 60 && minutes % 30 === 0) {
    const hours = minutes / 60;
    return `${minutes}m (${hours}h)`;
  }
  return `${minutes}m`;
}

/**
 * Computes a live flat-rate pricing suggestion from a duration string and shop hourly rate.
 */
export function computeBenchmarkSuggestion(
  duration: string,
  hourlyRate: number
): BenchmarkSuggestion | null {
  if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) {
    return null;
  }
  const minutes = parseDurationToMinutes(duration);
  if (minutes === null) {
    return null;
  }
  const suggestedFee = calculateProRatedLaborCharge(minutes, hourlyRate);
  if (suggestedFee <= 0) {
    return null;
  }
  return {
    minutes,
    hourlyRate,
    suggestedFee,
    formattedDuration: `${minutes}m`
  };
}
