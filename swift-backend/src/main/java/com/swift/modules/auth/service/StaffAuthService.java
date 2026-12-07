package com.swift.modules.auth.service;

import com.swift.config.SecretPolicyValidator;
import com.swift.modules.auth.dto.ElevationRequest;
import com.swift.modules.auth.dto.ElevationResponse;
import com.swift.modules.auth.dto.KioskAuthRequest;
import com.swift.modules.auth.dto.KioskAuthResponse;
import com.swift.modules.auth.dto.StaffProfileDto;
import com.swift.modules.auth.model.SecurityAuditLog;
import com.swift.modules.auth.model.StaffPermissions;
import com.swift.modules.auth.model.StaffProfile;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import com.swift.modules.auth.repository.StaffProfileRepository;
import com.swift.modules.auth.security.CookieSecurityHelper;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class StaffAuthService {

    private static final Logger log = LoggerFactory.getLogger(StaffAuthService.class);
    private static final String KIOSK_AUTH_ENDPOINT = "/api/v1/staff/kiosk-auth";
    private static final String ADMIN_ELEVATION_ENDPOINT = "/api/v1/staff/admin-elevation";
    private static final String UNIFORM_KIOSK_ERROR = "Invalid credentials. Please try again.";
    private static final String UNIFORM_ELEVATION_ERROR = "Invalid administrator credentials. Access denied.";
    private static final long KIOSK_COOKIE_MAX_AGE = 60L * 60L * 24L;
    private static final long ELEVATION_COOKIE_MAX_AGE = 3600L;

    private final StaffProfileRepository profileRepository;
    private final SecurityAuditLogRepository auditLogRepository;
    private final AuthRateLimitService rateLimitService;
    private final CookieSecurityHelper cookieSecurityHelper;
    private final PasswordEncoder passwordEncoder;
    private final Environment environment;
    private final String dummyBcryptHash;

    @Value("${swift.auth.admin-elevation-password:}")
    private String adminElevationPassword;

    @Value("${swift.auth.admin-elevation-pin:}")
    private String adminElevationPin;

    public StaffAuthService(StaffProfileRepository profileRepository,
                            SecurityAuditLogRepository auditLogRepository,
                            AuthRateLimitService rateLimitService,
                            CookieSecurityHelper cookieSecurityHelper,
                            PasswordEncoder passwordEncoder,
                            Environment environment) {
        this.profileRepository = profileRepository;
        this.auditLogRepository = auditLogRepository;
        this.rateLimitService = rateLimitService;
        this.cookieSecurityHelper = cookieSecurityHelper;
        this.passwordEncoder = passwordEncoder;
        this.environment = environment;
        this.dummyBcryptHash = passwordEncoder.encode("0000");
    }

    public KioskAuthResponse verifyKioskPin(KioskAuthRequest request, String clientIp, HttpServletResponse response) {
        String profileId = request.profileId() != null ? request.profileId().trim() : "";
        String pin = request.pin() != null ? request.pin().trim() : "";

        // Enforce brute-force lockout BEFORE credential verification (SIAA-141)
        rateLimitService.enforceNotLocked(KIOSK_AUTH_ENDPOINT, clientIp, profileId);

        if (!pin.matches("^\\d{4}$")) {
            rateLimitService.recordFailure(KIOSK_AUTH_ENDPOINT, clientIp, profileId);
            return KioskAuthResponse.failure("PIN must be exactly 4 numeric digits.", "INVALID_PIN");
        }

        // 1. Check Demo / Seed Mock Profiles in relaxed profiles (constant-time comparison)
        if (SecretPolicyValidator.isRelaxedProfile(environment)) {
            Optional<StaffProfileDto> demoProfile = resolveDemoStaff(profileId, pin);
            if (demoProfile.isPresent()) {
                StaffProfileDto profile = demoProfile.get();
                rateLimitService.recordSuccess(KIOSK_AUTH_ENDPOINT, clientIp, profileId);
                setKioskCookies(response, profile.id(), profile.role(), profile.fullName());
                return KioskAuthResponse.ok(profile);
            }
        }

        // 2. Database Lookup with constant-time BCrypt / MessageDigest verification & anti-enumeration
        boolean verified = false;
        StaffProfile matchedProfile = null;
        try {
            UUID uuid = UUID.fromString(profileId);
            Optional<StaffProfile> dbProfileOpt = profileRepository.findById(uuid);
            if (dbProfileOpt.isPresent()) {
                StaffProfile dbProfile = dbProfileOpt.get();
                boolean pinMatches = verifySecretConstantTime(pin, dbProfile.getPinCode());
                if (pinMatches && dbProfile.isActive()) {
                    verified = true;
                    matchedProfile = dbProfile;
                }
            } else {
                // Constant-time timing pad to prevent employee-ID enumeration
                passwordEncoder.matches(pin, dummyBcryptHash);
            }
        } catch (IllegalArgumentException ex) {
            passwordEncoder.matches(pin, dummyBcryptHash);
            log.warn("[StaffAuthService] Invalid UUID format on kiosk-auth from ip={}", clientIp);
        }

        if (verified && matchedProfile != null) {
            StaffPermissions permissions = matchedProfile.getPermissions() != null
                    ? matchedProfile.getPermissions()
                    : ("admin".equalsIgnoreCase(matchedProfile.getRole())
                        ? StaffPermissions.adminDefaults()
                        : StaffPermissions.cashierDefaults());

            StaffProfileDto profileDto = new StaffProfileDto(
                matchedProfile.getId().toString(),
                matchedProfile.getFullName(),
                matchedProfile.getEmail(),
                matchedProfile.getRole(),
                permissions,
                matchedProfile.isActive()
            );

            rateLimitService.recordSuccess(KIOSK_AUTH_ENDPOINT, clientIp, profileId);
            setKioskCookies(response, profileDto.id(), profileDto.role(), profileDto.fullName());
            return KioskAuthResponse.ok(profileDto);
        }

        rateLimitService.recordFailure(KIOSK_AUTH_ENDPOINT, clientIp, profileId);
        return KioskAuthResponse.failure(UNIFORM_KIOSK_ERROR, "INVALID_PIN");
    }

    public ElevationResponse verifyAdminElevation(ElevationRequest request, String terminalIp, HttpServletResponse response) {
        String ip = terminalIp != null && !terminalIp.isBlank() ? terminalIp.trim() : "Terminal #01 (Shop Floor)";

        // Enforce brute-force lockout BEFORE credential verification (SIAA-141)
        rateLimitService.enforceNotLocked(ADMIN_ELEVATION_ENDPOINT, ip, null);

        String credential = request != null && request.pinOrPassword() != null ? request.pinOrPassword().trim() : "";

        if (credential.isBlank()) {
            return ElevationResponse.failure("Please enter the administrator password.", "EMPTY_PASSWORD");
        }

        boolean relaxedProfile = SecretPolicyValidator.isRelaxedProfile(environment);
        boolean isValid = verifySecretConstantTime(credential, adminElevationPassword) ||
                          verifySecretConstantTime(credential, adminElevationPin) ||
                          (relaxedProfile && (
                              constantTimeMatches(credential, "admin123") ||
                              constantTimeMatches(credential, "admin") ||
                              constantTimeMatches(credential, "8888") ||
                              constantTimeMatches(credential, "1234")
                          ));

        if (!isValid) {
            rateLimitService.recordFailure(ADMIN_ELEVATION_ENDPOINT, ip, null);
            try {
                auditLogRepository.save(new SecurityAuditLog(
                    null,
                    "security@swift.ph",
                    "Failed Master Admin elevation attempt (Invalid Password/PIN)",
                    "security_alert",
                    ip,
                    Map.of("reason", "INVALID_CREDENTIALS", "attemptedAt", Instant.now().toString())
                ));
            } catch (Exception e) {
                log.warn("[StaffAuthService] Non-blocking audit log failure: {}", e.getMessage());
            }
            return ElevationResponse.failure(UNIFORM_ELEVATION_ERROR, "INVALID_PIN");
        }

        rateLimitService.recordSuccess(ADMIN_ELEVATION_ENDPOINT, ip, null);
        long expiresAt = Instant.now().getEpochSecond() + ELEVATION_COOKIE_MAX_AGE;

        try {
            auditLogRepository.save(new SecurityAuditLog(
                null,
                "admin@swift.ph",
                "Master Admin elevation granted for 1-hour administrative session",
                "warning",
                ip,
                Map.of("sessionDurationSeconds", ELEVATION_COOKIE_MAX_AGE, "elevatedAt", Instant.now().toString())
            ));
        } catch (Exception e) {
            log.warn("[StaffAuthService] Non-blocking audit log failure: {}", e.getMessage());
        }

        cookieSecurityHelper.addStrictHttpOnlyCookie(
                response,
                CookieSecurityHelper.ADMIN_ELEVATED_COOKIE,
                "true",
                ELEVATION_COOKIE_MAX_AGE
        );
        cookieSecurityHelper.issueCsrfTokenCookie(response, ELEVATION_COOKIE_MAX_AGE);

        return ElevationResponse.ok(expiresAt);
    }

    private boolean verifySecretConstantTime(String provided, String stored) {
        if (provided == null || stored == null || stored.isBlank()) {
            return false;
        }
        if (isBcryptHash(stored)) {
            try {
                return passwordEncoder.matches(provided, stored);
            } catch (Exception ex) {
                return false;
            }
        }
        return constantTimeMatches(provided, stored);
    }

    private static boolean isBcryptHash(String value) {
        return value.startsWith("$2a$") || value.startsWith("$2b$") || value.startsWith("$2y$");
    }

    private static boolean constantTimeMatches(String provided, String expected) {
        if (provided == null || expected == null || expected.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                provided.getBytes(StandardCharsets.UTF_8),
                expected.getBytes(StandardCharsets.UTF_8)
        );
    }

    private void setKioskCookies(HttpServletResponse response, String profileId, String role, String fullName) {
        cookieSecurityHelper.addHttpOnlySessionCookie(
                response, CookieSecurityHelper.STAFF_SESSION_COOKIE, profileId, KIOSK_COOKIE_MAX_AGE);
        cookieSecurityHelper.addHttpOnlySessionCookie(
                response, CookieSecurityHelper.SESSION_ROLE_COOKIE, role != null ? role.toLowerCase() : "staff", KIOSK_COOKIE_MAX_AGE);
        if (fullName != null) {
            cookieSecurityHelper.addReadableCookie(
                    response, CookieSecurityHelper.USER_NAME_COOKIE, fullName, KIOSK_COOKIE_MAX_AGE);
        }
        cookieSecurityHelper.issueCsrfTokenCookie(response, KIOSK_COOKIE_MAX_AGE);
    }

    private Optional<StaffProfileDto> resolveDemoStaff(String profileId, String pin) {
        if ("00000000-0000-0000-0000-000000000001".equalsIgnoreCase(profileId)) {
            if (constantTimeMatches(pin, "8888")) {
                return Optional.of(new StaffProfileDto(
                    profileId,
                    "Carlos Mendoza",
                    "admin@swift.local",
                    "admin",
                    StaffPermissions.adminDefaults(),
                    true
                ));
            }
        } else if ("00000000-0000-0000-0000-000000000002".equalsIgnoreCase(profileId)) {
            if (constantTimeMatches(pin, "1234")) {
                return Optional.of(new StaffProfileDto(
                    profileId,
                    "Mike Morales",
                    "cashier@swift.local",
                    "cashier",
                    new StaffPermissions(true, false, false, false, false, false),
                    true
                ));
            }
        } else if ("00000000-0000-0000-0000-000000000003".equalsIgnoreCase(profileId)) {
            if (constantTimeMatches(pin, "2222")) {
                return Optional.of(new StaffProfileDto(
                    profileId,
                    "Dante Reyes",
                    "mechanic1@swift.local",
                    "mechanic",
                    new StaffPermissions(false, false, false, false, false, false),
                    true
                ));
            }
        } else if ("00000000-0000-0000-0000-000000000004".equalsIgnoreCase(profileId)) {
            if (constantTimeMatches(pin, "3333")) {
                return Optional.of(new StaffProfileDto(
                    profileId,
                    "Rico Santos",
                    "warehouse@swift.local",
                    "inventory_clerk",
                    new StaffPermissions(false, false, false, true, false, false),
                    true
                ));
            }
        }
        return Optional.empty();
    }
}
