import {
  AI_CHAT_LIMITS,
  type AiRateLimitDecision,
  type AiRateLimiter,
} from "./types.ts";

export interface SlidingWindowRateLimiterOptions {
  maxPerMinute?: number;
  maxPerDay?: number;
  minuteWindowMs?: number;
  dayWindowMs?: number;
  maxTrackedUsers?: number;
  now?: () => number;
}

/**
 * In-memory per-user sliding-window rate limiter keyed by authenticated userId.
 * Enforces both rolling 60-second (RPM) and rolling 24-hour (RPD) windows to
 * protect Google Gemini free-tier quotas from accidental exhaustion.
 */
export function createSlidingWindowRateLimiter(
  options: SlidingWindowRateLimiterOptions = {}
): AiRateLimiter {
  const maxPerMinute =
    options.maxPerMinute ?? AI_CHAT_LIMITS.RATE_LIMIT_PER_MINUTE;
  const maxPerDay = options.maxPerDay ?? AI_CHAT_LIMITS.RATE_LIMIT_PER_DAY;
  const minuteWindowMs =
    options.minuteWindowMs ?? AI_CHAT_LIMITS.MINUTE_WINDOW_MS;
  const dayWindowMs = options.dayWindowMs ?? AI_CHAT_LIMITS.DAY_WINDOW_MS;
  const maxTrackedUsers = options.maxTrackedUsers ?? 1000;
  const now = options.now ?? (() => Date.now());

  const buckets = new Map<string, number[]>();

  function pruneStaleUsers(currentTime: number): void {
    const dayCutoff = currentTime - dayWindowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > dayCutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }

  function consume(userId: string): AiRateLimitDecision {
    const currentTime = now();
    const dayCutoff = currentTime - dayWindowMs;
    const minuteCutoff = currentTime - minuteWindowMs;

    if (buckets.size >= maxTrackedUsers && !buckets.has(userId)) {
      pruneStaleUsers(currentTime);
    }

    const existing = buckets.get(userId) ?? [];
    const withinDay = existing.filter((ts) => ts > dayCutoff);
    const withinMinute = withinDay.filter((ts) => ts > minuteCutoff);

    if (withinMinute.length >= maxPerMinute) {
      const oldestInMinute = withinMinute[0];
      const retryAfterMs = Math.max(
        1000,
        oldestInMinute + minuteWindowMs - currentTime
      );
      buckets.set(userId, withinDay);
      return {
        allowed: false,
        window: "minute",
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        remainingMinute: 0,
        remainingDay: Math.max(0, maxPerDay - withinDay.length),
      };
    }

    if (withinDay.length >= maxPerDay) {
      const oldestInDay = withinDay[0];
      const retryAfterMs = Math.max(
        1000,
        oldestInDay + dayWindowMs - currentTime
      );
      buckets.set(userId, withinDay);
      return {
        allowed: false,
        window: "day",
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        remainingMinute: Math.max(0, maxPerMinute - withinMinute.length),
        remainingDay: 0,
      };
    }

    withinDay.push(currentTime);
    buckets.set(userId, withinDay);

    return {
      allowed: true,
      remainingMinute: Math.max(0, maxPerMinute - (withinMinute.length + 1)),
      remainingDay: Math.max(0, maxPerDay - withinDay.length),
    };
  }

  function reset(userId?: string): void {
    if (typeof userId === "string") {
      buckets.delete(userId);
      return;
    }
    buckets.clear();
  }

  return { consume, reset };
}

export const defaultAiRateLimiter = createSlidingWindowRateLimiter();
