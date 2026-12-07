package com.swift.modules.auth;

import com.swift.modules.auth.exception.RateLimitExceededException;
import com.swift.modules.auth.model.SecurityAuditLog;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import com.swift.modules.auth.service.AuthRateLimitService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Unit tests for {@link AuthRateLimitService}: sliding-window tracking, dual IP+account keying,
 * progressive backoff (15m -> 30m -> 60m), success reset, and BRUTE_FORCE_LOCKOUT audit persistence.
 */
class AuthRateLimitServiceTests {

    private SecurityAuditLogRepository auditLogRepository;
    private AuthRateLimitService rateLimitService;
    private MutableClock clock;

    @BeforeEach
    void setUp() {
        auditLogRepository = mock(SecurityAuditLogRepository.class);
        when(auditLogRepository.save(any(SecurityAuditLog.class))).thenAnswer(inv -> inv.getArgument(0));
        rateLimitService = new AuthRateLimitService(auditLogRepository, 5, 900, 900);
        clock = new MutableClock(Instant.parse("2026-12-08T00:00:00Z"));
        rateLimitService.setClock(clock);
    }

    @Test
    @DisplayName("5 failed attempts allowed; 6th attempt triggers 15-minute lockout and persists BRUTE_FORCE_LOCKOUT audit log")
    void sixthAttemptTriggersLockoutAndAuditLog() {
        String endpoint = "/api/v1/staff/kiosk-auth";
        String ip = "192.168.1.50";
        String account = UUID.randomUUID().toString();

        for (int i = 0; i < 5; i++) {
            assertDoesNotThrow(() -> rateLimitService.enforceNotLocked(endpoint, ip, account));
            rateLimitService.recordFailure(endpoint, ip, account);
            clock.advanceSeconds(10);
        }

        RateLimitExceededException ex = assertThrows(
                RateLimitExceededException.class,
                () -> rateLimitService.enforceNotLocked(endpoint, ip, account)
        );
        assertEquals(900L, ex.getRetryAfterSeconds());
        assertEquals(endpoint, ex.getEndpoint());

        ArgumentCaptor<SecurityAuditLog> captor = ArgumentCaptor.forClass(SecurityAuditLog.class);
        verify(auditLogRepository, times(1)).save(captor.capture());
        SecurityAuditLog saved = captor.getValue();
        assertEquals(AuthRateLimitService.AUDIT_ACTION_LOCKOUT, saved.getAction());
        assertEquals(AuthRateLimitService.AUDIT_SEVERITY_ALERT, saved.getSeverity());
        assertEquals(ip, saved.getTerminalIp());
        assertEquals(UUID.fromString(account), saved.getUserId());
        assertEquals(endpoint, saved.getMetadata().get("endpoint"));
        assertEquals(900L, saved.getMetadata().get("retryAfterSeconds"));
    }

    @Test
    @DisplayName("Lockout enforces independently by IP (rotating target accounts) and by account (rotating IPs)")
    void dualKeyingEnforcesIpAndAccountIndependently() {
        String endpoint = "/api/v1/staff/kiosk-auth";
        String sharedIp = "10.0.0.77";

        // 5 failures from same IP targeting different accounts
        for (int i = 0; i < 5; i++) {
            rateLimitService.recordFailure(endpoint, sharedIp, UUID.randomUUID().toString());
        }
        // 6th attempt from same IP targeting yet another account is blocked
        assertThrows(RateLimitExceededException.class,
                () -> rateLimitService.enforceNotLocked(endpoint, sharedIp, UUID.randomUUID().toString()));

        rateLimitService.reset();

        // 5 failures targeting same account from 5 different IPs
        String targetAccount = UUID.randomUUID().toString();
        for (int i = 0; i < 5; i++) {
            rateLimitService.recordFailure(endpoint, "10.0.1." + i, targetAccount);
        }
        // 6th attempt targeting same account from a 6th IP is blocked
        assertThrows(RateLimitExceededException.class,
                () -> rateLimitService.enforceNotLocked(endpoint, "10.0.1.99", targetAccount));
    }

    @Test
    @DisplayName("Sliding window expires old failures after 15 minutes and progressive backoff escalates 15m -> 30m -> 60m")
    void slidingWindowAndProgressiveBackoff() {
        String endpoint = "/api/v1/auth/login";
        String ip = "192.168.10.5";
        String email = "cashier@swift.ph";

        // 4 failures, then wait 16 minutes -> window clears, no lockout
        for (int i = 0; i < 4; i++) {
            rateLimitService.recordFailure(endpoint, ip, email);
        }
        clock.advanceSeconds(960);
        assertDoesNotThrow(() -> rateLimitService.enforceNotLocked(endpoint, ip, email));

        // Lockout level 1: 5 failures -> 900s (15m)
        for (int i = 0; i < 5; i++) {
            rateLimitService.recordFailure(endpoint, ip, email);
        }
        RateLimitExceededException level1 = assertThrows(
                RateLimitExceededException.class,
                () -> rateLimitService.enforceNotLocked(endpoint, ip, email)
        );
        assertEquals(900L, level1.getRetryAfterSeconds());

        // Advance past level 1 lockout (901s), submit 5 more failures -> level 2: 1800s (30m)
        clock.advanceSeconds(901);
        assertDoesNotThrow(() -> rateLimitService.enforceNotLocked(endpoint, ip, email));
        for (int i = 0; i < 5; i++) {
            rateLimitService.recordFailure(endpoint, ip, email);
        }
        RateLimitExceededException level2 = assertThrows(
                RateLimitExceededException.class,
                () -> rateLimitService.enforceNotLocked(endpoint, ip, email)
        );
        assertEquals(1800L, level2.getRetryAfterSeconds());

        // Advance past level 2 lockout (1801s), submit 5 more failures -> level 3: 3600s (60m)
        clock.advanceSeconds(1801);
        assertDoesNotThrow(() -> rateLimitService.enforceNotLocked(endpoint, ip, email));
        for (int i = 0; i < 5; i++) {
            rateLimitService.recordFailure(endpoint, ip, email);
        }
        RateLimitExceededException level3 = assertThrows(
                RateLimitExceededException.class,
                () -> rateLimitService.enforceNotLocked(endpoint, ip, email)
        );
        assertEquals(3600L, level3.getRetryAfterSeconds());
    }

    @Test
    @DisplayName("Successful authentication resets accumulated failed attempts")
    void successResetsCounters() {
        String endpoint = "/api/v1/staff/admin-elevation";
        String ip = "172.16.0.2";

        for (int i = 0; i < 4; i++) {
            rateLimitService.recordFailure(endpoint, ip, null);
        }
        rateLimitService.recordSuccess(endpoint, ip, null);

        for (int i = 0; i < 4; i++) {
            rateLimitService.recordFailure(endpoint, ip, null);
        }
        assertDoesNotThrow(() -> rateLimitService.enforceNotLocked(endpoint, ip, null));
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        MutableClock(Instant initial) {
            this.current = initial;
        }

        void advanceSeconds(long seconds) {
            this.current = this.current.plusSeconds(seconds);
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
