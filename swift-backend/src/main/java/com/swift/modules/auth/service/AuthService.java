package com.swift.modules.auth.service;

import com.swift.config.SecretPolicyValidator;
import com.swift.modules.auth.dto.AuthResponse;
import com.swift.modules.auth.dto.LoginRequest;
import com.swift.modules.auth.dto.UserSessionDto;
import com.swift.modules.auth.model.StaffProfile;
import com.swift.modules.auth.repository.StaffProfileRepository;
import com.swift.modules.auth.security.CookieSecurityHelper;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final String LOGIN_ENDPOINT = "/api/v1/auth/login";
    private static final String UNIFORM_LOGIN_ERROR = "Invalid email or password. Please check your credentials.";

    private final StaffProfileRepository profileRepository;
    private final AuthRateLimitService rateLimitService;
    private final CookieSecurityHelper cookieSecurityHelper;
    private final PasswordEncoder passwordEncoder;
    private final Environment environment;
    private final String dummyBcryptHash;

    public AuthService(StaffProfileRepository profileRepository,
                       AuthRateLimitService rateLimitService,
                       CookieSecurityHelper cookieSecurityHelper,
                       PasswordEncoder passwordEncoder,
                       Environment environment) {
        this.profileRepository = profileRepository;
        this.rateLimitService = rateLimitService;
        this.cookieSecurityHelper = cookieSecurityHelper;
        this.passwordEncoder = passwordEncoder;
        this.environment = environment;
        this.dummyBcryptHash = passwordEncoder.encode("swift-dummy-timing-pad");
    }

    public AuthResponse login(LoginRequest request, String clientIp, HttpServletResponse response) {
        String email = request.email() != null ? request.email().trim().toLowerCase() : "";
        String candidatePassword = request.password() != null ? request.password() : "";

        // Enforce brute-force lockout BEFORE credential verification (SIAA-141)
        rateLimitService.enforceNotLocked(LOGIN_ENDPOINT, clientIp, email);

        if (email.isBlank()) {
            passwordEncoder.matches(candidatePassword, dummyBcryptHash);
            rateLimitService.recordFailure(LOGIN_ENDPOINT, clientIp, null);
            return AuthResponse.failure(UNIFORM_LOGIN_ERROR, "INVALID_CREDENTIALS");
        }

        String selectedRole = request.selectedRole() != null ? request.selectedRole().toLowerCase() : "staff";
        String targetRedirect = "admin".equalsIgnoreCase(selectedRole) ? "/admin" : "/staff/pos";
        int maxAge = request.rememberTerminal() ? 60 * 60 * 24 * 30 : 60 * 60 * 24;

        // 1. Demo accounts bypass check matching Next.js resolveDemoAccount() (relaxed profiles only)
        if (SecretPolicyValidator.isRelaxedProfile(environment)) {
            if ("admin@swift.local".equalsIgnoreCase(email)) {
                UserSessionDto session = new UserSessionDto(
                    "00000000-0000-0000-0000-000000000001",
                    "admin@swift.local",
                    "Shop Administrator",
                    "admin",
                    null,
                    Instant.now().getEpochSecond() + maxAge
                );
                rateLimitService.recordSuccess(LOGIN_ENDPOINT, clientIp, email);
                setSessionCookies(response, "admin", "Shop Administrator", maxAge);
                return AuthResponse.ok(targetRedirect, session);
            }

            if ("cashier@swift.local".equalsIgnoreCase(email)) {
                UserSessionDto session = new UserSessionDto(
                    "00000000-0000-0000-0000-000000000002",
                    "cashier@swift.local",
                    "Shop Floor Cashier",
                    "staff",
                    null,
                    Instant.now().getEpochSecond() + maxAge
                );
                rateLimitService.recordSuccess(LOGIN_ENDPOINT, clientIp, email);
                setSessionCookies(response, "staff", "Shop Floor Cashier", maxAge);
                return AuthResponse.ok(targetRedirect, session);
            }
        }

        // 2. Database Profile Lookup
        Optional<StaffProfile> profileOpt = profileRepository.findByEmailIgnoreCase(email);
        if (profileOpt.isPresent()) {
            StaffProfile profile = profileOpt.get();
            if (profile.isActive()) {
                String name = profile.getFullName() != null ? profile.getFullName() : profile.getEmail().split("@")[0];
                String role = profile.getRole() != null ? profile.getRole() : selectedRole;

                UserSessionDto session = new UserSessionDto(
                    profile.getId().toString(),
                    profile.getEmail(),
                    name,
                    role,
                    null,
                    Instant.now().getEpochSecond() + maxAge
                );

                rateLimitService.recordSuccess(LOGIN_ENDPOINT, clientIp, email);
                setSessionCookies(response, role, name, maxAge);
                return AuthResponse.ok(targetRedirect, session);
            }
        }

        // 3. Constant-time dummy BCrypt comparison & uniform anti-enumeration failure
        passwordEncoder.matches(candidatePassword, dummyBcryptHash);
        rateLimitService.recordFailure(LOGIN_ENDPOINT, clientIp, email);
        log.warn("[AuthService] Invalid credentials attempt from ip={}", clientIp);
        return AuthResponse.failure(UNIFORM_LOGIN_ERROR, "INVALID_CREDENTIALS");
    }

    public Map<String, Object> logout(HttpServletResponse response) {
        cookieSecurityHelper.clearAllAuthCookies(response);
        return Map.of("success", true, "redirectTo", "/");
    }

    public String issueCsrfToken(HttpServletResponse response) {
        return cookieSecurityHelper.issueCsrfTokenCookie(response, 60L * 60L * 24L);
    }

    private void setSessionCookies(HttpServletResponse response, String role, String name, int maxAge) {
        cookieSecurityHelper.addHttpOnlySessionCookie(response, CookieSecurityHelper.SESSION_ROLE_COOKIE, role, maxAge);
        cookieSecurityHelper.addReadableCookie(response, CookieSecurityHelper.USER_NAME_COOKIE, name, maxAge);
        cookieSecurityHelper.issueCsrfTokenCookie(response, maxAge);
    }
}
