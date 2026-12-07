package com.swift.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.swift.modules.auth.dto.ElevationRequest;
import com.swift.modules.auth.dto.KioskAuthRequest;
import com.swift.modules.auth.dto.LoginRequest;
import com.swift.modules.auth.model.SecurityAuditLog;
import com.swift.modules.auth.model.StaffProfile;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import com.swift.modules.auth.repository.StaffProfileRepository;
import com.swift.modules.auth.security.SwiftUserPrincipal;
import com.swift.modules.auth.service.AuthRateLimitService;
import com.swift.modules.auth.service.SupabaseJwksValidator;
import com.swift.modules.shift.dto.ClockInRequest;
import com.swift.modules.shift.repository.StaffShiftRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * SIAA-141 ([SEC-05]): End-to-end integration tests for:
 * - Scenario 1: Brute-force lockout (5 attempts -> 6th returns 429 + Retry-After + BRUTE_FORCE_LOCKOUT audit log)
 * - Scenario 2: Cross-site forged cookie requests blocked with 403 Forbidden
 * - Scenario 3: Legitimate double-submit CSRF & stateless Bearer JWT mutations succeed
 * - Scenario 4: Auth/kiosk cookie flags (HttpOnly, SameSite=Lax/Strict) & CSRF bootstrap
 * - Scenario 5: Constant-time BCrypt PIN verification & uniform anti-enumeration errors
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@ExtendWith(OutputCaptureExtension.class)
class BruteForceAndCsrfHardeningTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuthRateLimitService rateLimitService;

    @Autowired
    private SecurityAuditLogRepository auditLogRepository;

    @Autowired
    private StaffProfileRepository staffProfileRepository;

    @Autowired
    private StaffShiftRepository shiftRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockBean
    private SupabaseJwksValidator jwksValidator;

    @BeforeEach
    void setUp() {
        rateLimitService.reset();
        auditLogRepository.deleteAll();
    }

    @AfterEach
    void tearDown() {
        rateLimitService.reset();
    }

    // =========================================================================
    // Scenario 1: Brute-force lockout across kiosk-auth, admin-elevation, login
    // =========================================================================

    @Test
    @DisplayName("Scenario 1a: 5 failed /api/v1/staff/kiosk-auth attempts -> 6th returns 429 + Retry-After + BRUTE_FORCE_LOCKOUT audit log")
    void kioskAuthBruteForceTriggers429AndAuditLog() throws Exception {
        String targetProfileId = "00000000-0000-0000-0000-000000000002";
        KioskAuthRequest badPin = new KioskAuthRequest(targetProfileId, "9999");
        String payload = objectMapper.writeValueAsString(badPin);

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/staff/kiosk-auth")
                            .header("X-Forwarded-For", "192.168.50.10")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_PIN"));
        }

        // 6th attempt from same IP -> 429 with Retry-After
        MvcResult lockedResult = mockMvc.perform(post("/api/v1/staff/kiosk-auth")
                        .header("X-Forwarded-For", "192.168.50.10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.error").value("Too Many Requests"))
                .andReturn();

        long retryAfter = Long.parseLong(lockedResult.getResponse().getHeader(HttpHeaders.RETRY_AFTER));
        assertTrue(retryAfter > 0 && retryAfter <= 900, "Expected Retry-After in (0, 900], got " + retryAfter);

        // 6th attempt targeting same account from a DIFFERENT IP is also locked -> 429
        mockMvc.perform(post("/api/v1/staff/kiosk-auth")
                        .header("X-Forwarded-For", "192.168.50.99")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(logs.stream().anyMatch(l ->
                AuthRateLimitService.AUDIT_ACTION_LOCKOUT.equals(l.getAction())
                        && AuthRateLimitService.AUDIT_SEVERITY_ALERT.equals(l.getSeverity())
                        && "192.168.50.10".equals(l.getTerminalIp())),
                "Expected BRUTE_FORCE_LOCKOUT security_alert row in security_audit_logs");
    }

    @Test
    @DisplayName("Scenario 1b: 5 failed /api/v1/staff/admin-elevation attempts -> 6th returns 429 + Retry-After + BRUTE_FORCE_LOCKOUT audit log")
    void adminElevationBruteForceTriggers429AndAuditLog() throws Exception {
        String payload = objectMapper.writeValueAsString(new ElevationRequest("wrong-secret"));

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/staff/admin-elevation")
                            .header("X-Forwarded-For", "10.10.0.5")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/v1/staff/admin-elevation")
                        .header("X-Forwarded-For", "10.10.0.5")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.status").value(429));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(logs.stream().anyMatch(l ->
                AuthRateLimitService.AUDIT_ACTION_LOCKOUT.equals(l.getAction())
                        && "10.10.0.5".equals(l.getTerminalIp())));
    }

    @Test
    @DisplayName("Scenario 1c: 5 failed /api/v1/auth/login attempts -> 6th returns 429 + Retry-After + BRUTE_FORCE_LOCKOUT audit log")
    void loginBruteForceTriggers429AndAuditLog() throws Exception {
        LoginRequest badLogin = new LoginRequest("victim@swift.ph", "wrongpass", "admin", false);
        String payload = objectMapper.writeValueAsString(badLogin);

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                            .header("X-Forwarded-For", "10.20.0.8")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        }

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("X-Forwarded-For", "10.20.0.8")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.status").value(429));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(logs.stream().anyMatch(l ->
                AuthRateLimitService.AUDIT_ACTION_LOCKOUT.equals(l.getAction())
                        && "victim@swift.ph".equals(l.getUserEmail())));
    }

    // =========================================================================
    // Scenario 2: Cross-site forged cookie requests to mutating endpoints -> 403
    // =========================================================================

    @Test
    @DisplayName("Scenario 2: Cookie-authenticated POST/PUT/PATCH/DELETE without CSRF token or from untrusted Origin returns 403")
    void forgedCookieMutationsRejectedWith403(CapturedOutput output) throws Exception {
        UUID adminId = UUID.randomUUID();
        Cookie roleCookie = new Cookie("swift-session-role", "admin");
        Cookie staffCookie = new Cookie("swift-staff-session", adminId.toString());
        Cookie csrfCookie = new Cookie("XSRF-TOKEN", "valid-token-value");

        // 1. Missing CSRF token on POST -> 403
        mockMvc.perform(post("/api/v1/shifts/clock-in")
                        .cookie(roleCookie, staffCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.error").value("Forbidden"));

        // 2. Mismatched CSRF token on PUT -> 403
        mockMvc.perform(put("/api/v1/admin/users/" + adminId)
                        .cookie(roleCookie, staffCookie, csrfCookie)
                        .header("X-CSRF-Token", "wrong-token-value")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        // 3. Untrusted third-party Origin on PATCH (even with matching CSRF token) -> 403
        mockMvc.perform(patch("/api/v1/admin/users/" + adminId + "/status")
                        .cookie(roleCookie, staffCookie, csrfCookie)
                        .header("X-CSRF-Token", "valid-token-value")
                        .header("Origin", "https://evil.example.com")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        // 4. Untrusted Referer on DELETE -> 403
        mockMvc.perform(delete("/api/v1/admin/users/" + adminId)
                        .cookie(roleCookie, staffCookie, csrfCookie)
                        .header("X-CSRF-Token", "valid-token-value")
                        .header("Referer", "https://attacker.example.org/phish.html"))
                .andExpect(status().isForbidden());

        assertTrue(output.getOut().contains("[SECURITY_DENIAL]"),
                "Expected [SECURITY_DENIAL] log entry for CSRF rejection");
    }

    // =========================================================================
    // Scenario 3: Legitimate double-submit CSRF & stateless Bearer JWT succeed
    // =========================================================================

    @Test
    @DisplayName("Scenario 3a: Cookie-authenticated POST with valid XSRF-TOKEN + X-CSRF-Token + trusted Origin succeeds")
    void legitimateCookieMutationWithCsrfSucceeds() throws Exception {
        UUID staffId = UUID.randomUUID();
        StaffProfile profile = new StaffProfile();
        profile.setId(staffId);
        profile.setEmail("csrf-ok@swift.ph");
        profile.setFullName("CSRF Tester");
        profile.setRole("cashier");
        profile.setStatus("Active");
        staffProfileRepository.save(profile);

        // Fetch CSRF token from GET /api/v1/auth/csrf
        MvcResult csrfResult = mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.csrfToken").isNotEmpty())
                .andReturn();
        String csrfToken = objectMapper.readTree(csrfResult.getResponse().getContentAsString())
                .get("csrfToken").asText();

        ClockInRequest clockIn = new ClockInRequest(staffId, "Terminal #01", "Valid CSRF shift");
        mockMvc.perform(post("/api/v1/shifts/clock-in")
                        .cookie(new Cookie("swift-session-role", "cashier"),
                                new Cookie("swift-staff-session", staffId.toString()),
                                new Cookie("XSRF-TOKEN", csrfToken))
                        .header("Origin", "http://localhost:3000")
                        .header("X-CSRF-Token", csrfToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(clockIn)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.staffId").value(staffId.toString()));

        shiftRepository.deleteAll();
        staffProfileRepository.deleteById(staffId);
    }

    @Test
    @DisplayName("Scenario 3b: Stateless Authorization Bearer JWT mutation bypasses cookie CSRF check and succeeds")
    void bearerJwtMutationBypassesCsrfCheck() throws Exception {
        UUID staffId = UUID.randomUUID();
        StaffProfile profile = new StaffProfile();
        profile.setId(staffId);
        profile.setEmail("jwt-user@swift.ph");
        profile.setFullName("JWT Cashier");
        profile.setRole("cashier");
        profile.setStatus("Active");
        staffProfileRepository.save(profile);

        SwiftUserPrincipal jwtPrincipal = new SwiftUserPrincipal(
                staffId, "jwt-user@swift.ph", "JWT Cashier", "cashier",
                SwiftUserPrincipal.AuthSource.SUPABASE_JWT, false
        );
        when(jwksValidator.validateToken("valid-supabase-jwt")).thenReturn(Optional.of(jwtPrincipal));

        ClockInRequest clockIn = new ClockInRequest(staffId, "Terminal #02", "Stateless JWT shift");
        mockMvc.perform(post("/api/v1/shifts/clock-in")
                        .header("Authorization", "Bearer valid-supabase-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(clockIn)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.staffId").value(staffId.toString()));

        shiftRepository.deleteAll();
        staffProfileRepository.deleteById(staffId);
    }

    // =========================================================================
    // Scenario 4 & 5: Cookie flags (HttpOnly, SameSite) & BCrypt anti-enumeration
    // =========================================================================

    @Test
    @DisplayName("Scenario 4: Login and kiosk-auth emit HttpOnly and SameSite=Lax cookies alongside XSRF-TOKEN")
    void authEndpointsEmitHardenedCookieAttributes() throws Exception {
        LoginRequest login = new LoginRequest("admin@swift.local", "password123", "admin", false);
        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(login)))
                .andExpect(status().isOk())
                .andReturn();

        List<String> cookies = loginResult.getResponse().getHeaders(HttpHeaders.SET_COOKIE);
        String roleHeader = cookies.stream()
                .filter(h -> h.startsWith("swift-session-role="))
                .findFirst()
                .orElseThrow();
        assertTrue(roleHeader.contains("HttpOnly"), "Expected HttpOnly on swift-session-role: " + roleHeader);
        assertTrue(roleHeader.contains("SameSite=Lax"), "Expected SameSite=Lax on swift-session-role: " + roleHeader);

        assertTrue(cookies.stream().anyMatch(h -> h.startsWith("XSRF-TOKEN=") && h.contains("SameSite=Lax")),
                "Expected XSRF-TOKEN cookie with SameSite=Lax on login");
    }

    @Test
    @DisplayName("Scenario 5: BCrypt PIN verification works and unknown vs wrong PIN return uniform error messages")
    void bcryptPinVerificationAndUniformAntiEnumerationErrors() throws Exception {
        UUID staffId = UUID.randomUUID();
        StaffProfile profile = new StaffProfile();
        profile.setId(staffId);
        profile.setEmail("bcrypt-staff@swift.ph");
        profile.setFullName("BCrypt Staff");
        profile.setRole("cashier");
        profile.setStatus("Active");
        profile.setPinCode(passwordEncoder.encode("4567"));
        staffProfileRepository.save(profile);

        // Valid BCrypt PIN succeeds
        mockMvc.perform(post("/api/v1/staff/kiosk-auth")
                        .header("X-Forwarded-For", "10.30.0.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new KioskAuthRequest(staffId.toString(), "4567"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Existing user + wrong PIN
        MvcResult wrongPinResult = mockMvc.perform(post("/api/v1/staff/kiosk-auth")
                        .header("X-Forwarded-For", "10.30.0.2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new KioskAuthRequest(staffId.toString(), "0000"))))
                .andExpect(status().isBadRequest())
                .andReturn();

        // Nonexistent UUID + PIN
        MvcResult unknownUserResult = mockMvc.perform(post("/api/v1/staff/kiosk-auth")
                        .header("X-Forwarded-For", "10.30.0.3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new KioskAuthRequest(UUID.randomUUID().toString(), "0000"))))
                .andExpect(status().isBadRequest())
                .andReturn();

        // Identical error message and code (no employee-ID enumeration)
        assertEquals(
                wrongPinResult.getResponse().getContentAsString(),
                unknownUserResult.getResponse().getContentAsString(),
                "Error responses for existing-user-wrong-PIN and unknown-user must be identical"
        );

        staffProfileRepository.deleteById(staffId);
    }
}
