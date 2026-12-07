package com.swift.modules.auth.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.swift.modules.auth.exception.RateLimitExceededException;
import com.swift.modules.auth.model.SecurityAuditLog;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Sliding-window brute-force rate limiter and progressive lockout engine keyed by both
 * client IP and target staff account (profileId / email) across authentication endpoints (SIAA-141).
 */
@Service
public class AuthRateLimitService {

    private static final Logger log = LoggerFactory.getLogger(AuthRateLimitService.class);

    public static final String AUDIT_ACTION_LOCKOUT = "BRUTE_FORCE_LOCKOUT";
    public static final String AUDIT_SEVERITY_ALERT = "security_alert";
    private static final int MAX_LOCKOUT_LEVEL = 3;

    private final SecurityAuditLogRepository auditLogRepository;
    private final int maxAttempts;
    private final long windowSeconds;
    private final long baseLockoutSeconds;
    private volatile Clock clock;

    private final Cache<String, AttemptBucket> buckets = Caffeine.newBuilder()
            .maximumSize(50_000)
            .expireAfterAccess(Duration.ofHours(2))
            .build();

    public AuthRateLimitService(
            SecurityAuditLogRepository auditLogRepository,
            @Value("${swift.auth.rate-limit.max-attempts:5}") int maxAttempts,
            @Value("${swift.auth.rate-limit.window-seconds:900}") long windowSeconds,
            @Value("${swift.auth.rate-limit.base-lockout-seconds:900}") long baseLockoutSeconds) {
        this.auditLogRepository = auditLogRepository;
        this.maxAttempts = Math.max(1, maxAttempts);
        this.windowSeconds = Math.max(1L, windowSeconds);
        this.baseLockoutSeconds = Math.max(1L, baseLockoutSeconds);
        this.clock = Clock.systemUTC();
    }

    /**
     * Checks whether the IP or target account is currently locked out or has reached the
     * maximum failed attempts within the sliding window. Throws {@link RateLimitExceededException}
     * and persists a {@code BRUTE_FORCE_LOCKOUT} entry to {@code security_audit_logs} when blocked.
     */
    public void enforceNotLocked(String endpoint, String clientIp, String accountKey) {
        Instant now = clock.instant();
        String normalizedIp = normalizeIp(clientIp);
        String normalizedAccount = normalizeAccount(accountKey);

        AttemptBucket ipBucket = buckets.getIfPresent(ipBucketKey(endpoint, normalizedIp));
        AttemptBucket accountBucket = normalizedAccount != null
                ? buckets.getIfPresent(accountBucketKey(endpoint, normalizedAccount))
                : null;

        LockoutResult ipLock = evaluateOrTriggerLockout(ipBucket, now);
        LockoutResult acctLock = evaluateOrTriggerLockout(accountBucket, now);

        if (ipLock.locked || acctLock.locked) {
            long retryAfterSeconds = Math.max(ipLock.retryAfterSeconds, acctLock.retryAfterSeconds);
            int lockoutLevel = Math.max(ipLock.lockoutLevel, acctLock.lockoutLevel);
            String keyType = (ipLock.locked && acctLock.locked)
                    ? "IP_AND_ACCOUNT"
                    : (ipLock.locked ? "IP" : "ACCOUNT");

            persistLockoutAudit(endpoint, normalizedIp, normalizedAccount, keyType, retryAfterSeconds, lockoutLevel, now);

            throw new RateLimitExceededException(
                    retryAfterSeconds,
                    endpoint,
                    "Too many failed authentication attempts. Please try again later."
            );
        }
    }

    /**
     * Records a failed credential attempt against both IP and account sliding-window buckets.
     */
    public void recordFailure(String endpoint, String clientIp, String accountKey) {
        Instant now = clock.instant();
        String normalizedIp = normalizeIp(clientIp);
        String normalizedAccount = normalizeAccount(accountKey);

        appendFailure(ipBucketKey(endpoint, normalizedIp), now);
        if (normalizedAccount != null) {
            appendFailure(accountBucketKey(endpoint, normalizedAccount), now);
        }
    }

    /**
     * Resets failed-attempt counters upon successful authentication.
     */
    public void recordSuccess(String endpoint, String clientIp, String accountKey) {
        String normalizedIp = normalizeIp(clientIp);
        String normalizedAccount = normalizeAccount(accountKey);

        buckets.invalidate(ipBucketKey(endpoint, normalizedIp));
        if (normalizedAccount != null) {
            buckets.invalidate(accountBucketKey(endpoint, normalizedAccount));
        }
    }

    /**
     * Clears all in-memory buckets (intended for deterministic test isolation).
     */
    public void reset() {
        buckets.invalidateAll();
    }

    /**
     * Overrides the internal clock (intended for deterministic unit/integration tests).
     */
    public void setClock(Clock clock) {
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public static String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int commaIdx = forwarded.indexOf(',');
            String firstHop = commaIdx >= 0 ? forwarded.substring(0, commaIdx) : forwarded;
            if (!firstHop.isBlank()) {
                return firstHop.trim();
            }
        }
        String remoteAddr = request.getRemoteAddr();
        return (remoteAddr != null && !remoteAddr.isBlank()) ? remoteAddr.trim() : "unknown";
    }

    private void appendFailure(String key, Instant now) {
        AttemptBucket bucket = buckets.get(key, k -> new AttemptBucket());
        if (bucket == null) {
            return;
        }
        synchronized (bucket) {
            bucket.prune(now, windowSeconds);
            bucket.failedTimestamps.addLast(now);
        }
    }

    private LockoutResult evaluateOrTriggerLockout(AttemptBucket bucket, Instant now) {
        if (bucket == null) {
            return LockoutResult.NOT_LOCKED;
        }
        synchronized (bucket) {
            if (bucket.lockedUntil != null) {
                if (now.isBefore(bucket.lockedUntil)) {
                    long remaining = computeRemainingSeconds(now, bucket.lockedUntil);
                    return new LockoutResult(true, remaining, bucket.lockoutLevel);
                }
                // Lockout window expired; clear lockedUntil but retain lockoutLevel for progressive backoff
                bucket.lockedUntil = null;
            }

            bucket.prune(now, windowSeconds);
            if (bucket.failedTimestamps.size() >= maxAttempts) {
                bucket.lockoutLevel = Math.min(bucket.lockoutLevel + 1, MAX_LOCKOUT_LEVEL);
                long lockoutDuration = computeProgressiveLockoutSeconds(bucket.lockoutLevel);
                bucket.lockedUntil = now.plusSeconds(lockoutDuration);
                bucket.failedTimestamps.clear();
                return new LockoutResult(true, lockoutDuration, bucket.lockoutLevel);
            }

            return LockoutResult.NOT_LOCKED;
        }
    }

    private long computeProgressiveLockoutSeconds(int level) {
        // Level 1: 1x (15m), Level 2: 2x (30m), Level 3+: 4x (60m)
        long multiplier = switch (level) {
            case 1 -> 1L;
            case 2 -> 2L;
            default -> 4L;
        };
        return baseLockoutSeconds * multiplier;
    }

    private static long computeRemainingSeconds(Instant now, Instant lockedUntil) {
        long millis = Duration.between(now, lockedUntil).toMillis();
        return Math.max(1L, (millis + 999L) / 1000L);
    }

    private void persistLockoutAudit(String endpoint,
                                     String clientIp,
                                     String accountKey,
                                     String lockoutKeyType,
                                     long retryAfterSeconds,
                                     int lockoutLevel,
                                     Instant now) {
        try {
            UUID userId = tryParseUuid(accountKey);
            String userEmail = (accountKey != null && accountKey.contains("@"))
                    ? accountKey
                    : "security@swift.ph";

            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("endpoint", endpoint);
            metadata.put("lockoutKeyType", lockoutKeyType);
            metadata.put("retryAfterSeconds", retryAfterSeconds);
            metadata.put("lockoutLevel", lockoutLevel);
            metadata.put("lockedAt", now.toString());
            if (accountKey != null && !accountKey.isBlank()) {
                metadata.put("targetAccount", accountKey);
            }

            auditLogRepository.save(new SecurityAuditLog(
                    userId,
                    userEmail,
                    AUDIT_ACTION_LOCKOUT,
                    AUDIT_SEVERITY_ALERT,
                    clientIp,
                    metadata
            ));
        } catch (Exception e) {
            log.warn("[AuthRateLimitService] Non-blocking audit log failure during BRUTE_FORCE_LOCKOUT: {}", e.getMessage());
        }
    }

    private static UUID tryParseUuid(String candidate) {
        if (candidate == null || candidate.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(candidate);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static String ipBucketKey(String endpoint, String normalizedIp) {
        return endpoint + ":ip:" + normalizedIp;
    }

    private static String accountBucketKey(String endpoint, String normalizedAccount) {
        return endpoint + ":acct:" + normalizedAccount;
    }

    private static String normalizeIp(String clientIp) {
        return (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
    }

    private static String normalizeAccount(String accountKey) {
        if (accountKey == null || accountKey.isBlank()) {
            return null;
        }
        return accountKey.trim().toLowerCase(Locale.ROOT);
    }

    private static final class AttemptBucket {
        final Deque<Instant> failedTimestamps = new ArrayDeque<>();
        Instant lockedUntil;
        int lockoutLevel;

        void prune(Instant now, long windowSeconds) {
            Instant cutoff = now.minusSeconds(windowSeconds);
            while (!failedTimestamps.isEmpty() && failedTimestamps.peekFirst().isBefore(cutoff)) {
                failedTimestamps.pollFirst();
            }
        }
    }

    private record LockoutResult(boolean locked, long retryAfterSeconds, int lockoutLevel) {
        static final LockoutResult NOT_LOCKED = new LockoutResult(false, 0L, 0);
    }
}
