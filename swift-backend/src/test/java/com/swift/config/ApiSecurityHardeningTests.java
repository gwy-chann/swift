package com.swift.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.swift.modules.shift.dto.ClockInRequest;
import com.swift.modules.shift.dto.ClockOutRequest;
import com.swift.modules.shift.model.StaffShift;
import com.swift.modules.shift.repository.StaffShiftRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * SIAA-140 ([SEC-04]): Automated verification of default-deny SecurityFilterChain,
 * granular RBAC guards, shift own-user enforcement, denial logging, and strict CORS.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@ExtendWith(OutputCaptureExtension.class)
class ApiSecurityHardeningTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private StaffShiftRepository shiftRepository;

    // =========================================================================
    // Scenario 1: Unauthenticated requests rejected with 401 + ErrorDetails
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {
        "/api/v1/analytics/kpis",
        "/api/v1/analytics/revenue-trend",
        "/api/v1/analytics/accounting-csv",
        "/api/v1/pos/transactions",
        "/api/v1/pos/services",
        "/api/v1/shifts/active/00000000-0000-0000-0000-000000000001",
        "/api/v1/staff/attendance-history",
        "/api/v1/admin/users",
        "/api/v1/unrecognized-api-route",
        "/internal/secret-unrecognized-route"
    })
    @DisplayName("Scenario 1: Unauthenticated GET to operational, analytics, or unrecognized routes returns 401 with sanitized ErrorDetails")
    void unauthenticatedRequestsRejectedWith401(String uri) throws Exception {
        mockMvc.perform(get(uri).accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401))
            .andExpect(jsonPath("$.error").value("Unauthorized"))
            .andExpect(jsonPath("$.message").value("Full authentication is required to access this resource"))
            .andExpect(jsonPath("$.path").value(uri))
            .andExpect(jsonPath("$.timestamp").isNotEmpty());
    }

    @Test
    @DisplayName("Scenario 1: Unauthenticated POST to /api/v1/pos/checkout returns 401")
    void unauthenticatedPosCheckoutRejectedWith401() throws Exception {
        mockMvc.perform(post("/api/v1/pos/checkout")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401))
            .andExpect(jsonPath("$.error").value("Unauthorized"));
    }

    // =========================================================================
    // Scenario 2: Non-admin roles rejected with 403 + authorization denial log
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {"cashier", "mechanic", "inventory_clerk"})
    @DisplayName("Scenario 2: Non-admin staff accessing /api/v1/analytics/kpis receives 403 and logs [SECURITY_DENIAL]")
    void nonAdminCannotAccessAnalytics(String role, CapturedOutput output) throws Exception {
        UUID staffId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/analytics/kpis")
                .cookie(new Cookie("swift-session-role", role),
                        new Cookie("swift-staff-session", staffId.toString()))
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.status").value(403))
            .andExpect(jsonPath("$.error").value("Forbidden"))
            .andExpect(jsonPath("$.path").value("/api/v1/analytics/kpis"));

        assertTrue(output.getOut().contains("[SECURITY_DENIAL]"),
            "Expected [SECURITY_DENIAL] log entry for forbidden analytics request");
        assertTrue(output.getOut().contains("/api/v1/analytics/kpis"),
            "Expected denied URI in [SECURITY_DENIAL] log entry");
    }

    @ParameterizedTest
    @ValueSource(strings = {"cashier", "mechanic", "inventory_clerk"})
    @DisplayName("Scenario 2: Non-admin staff accessing /api/v1/admin/users receives 403 and logs [SECURITY_DENIAL]")
    void nonAdminCannotAccessAdminEndpoints(String role, CapturedOutput output) throws Exception {
        UUID staffId = UUID.randomUUID();
        mockMvc.perform(get("/api/v1/admin/users")
                .cookie(new Cookie("swift-session-role", role),
                        new Cookie("swift-staff-session", staffId.toString()))
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.status").value(403))
            .andExpect(jsonPath("$.error").value("Forbidden"));

        assertTrue(output.getOut().contains("[SECURITY_DENIAL]"),
            "Expected [SECURITY_DENIAL] log entry for forbidden admin request");
    }

    // =========================================================================
    // POS Role Guard: ADMIN & CASHIER allowed; MECHANIC & INVENTORY_CLERK denied
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {"admin", "cashier"})
    @DisplayName("POS endpoints allow ADMIN and CASHIER roles")
    void posAllowsAdminAndCashier(String role) throws Exception {
        mockMvc.perform(get("/api/v1/pos/services")
                .cookie(new Cookie("swift-session-role", role),
                        new Cookie("swift-staff-session", UUID.randomUUID().toString()))
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"mechanic", "inventory_clerk"})
    @DisplayName("POS endpoints reject MECHANIC and INVENTORY_CLERK with 403")
    void posRejectsMechanicAndInventoryClerk(String role) throws Exception {
        mockMvc.perform(get("/api/v1/pos/services")
                .cookie(new Cookie("swift-session-role", role),
                        new Cookie("swift-staff-session", UUID.randomUUID().toString()))
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.status").value(403));
    }

    // =========================================================================
    // Shift Own-User or ADMIN Enforcement
    // =========================================================================

    @Test
    @DisplayName("Non-admin cannot access or mutate another staff member's shifts (403); ADMIN can")
    void shiftEndpointsEnforceOwnUserOrAdmin(CapturedOutput output) throws Exception {
        UUID staffA = UUID.randomUUID();
        UUID staffB = UUID.randomUUID();

        StaffShift staffBShift = shiftRepository.save(
            new StaffShift(staffB, "Staff B", "Terminal #02", "B shift")
        );

        // Staff A trying to read Staff B's active shift -> 403
        mockMvc.perform(get("/api/v1/shifts/active/" + staffB)
                .cookie(new Cookie("swift-session-role", "cashier"),
                        new Cookie("swift-staff-session", staffA.toString())))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.status").value(403));

        // Staff A trying to read Staff B's attendance history -> 403
        mockMvc.perform(get("/api/v1/staff/attendance-history?staffId=" + staffB)
                .cookie(new Cookie("swift-session-role", "cashier"),
                        new Cookie("swift-staff-session", staffA.toString())))
            .andExpect(status().isForbidden());

        // Staff A trying to clock in for Staff B -> 403
        ClockInRequest forgedClockIn = new ClockInRequest(staffB, "Terminal #01", "Forged");
        mockMvc.perform(post("/api/v1/shifts/clock-in")
                .cookie(new Cookie("swift-session-role", "cashier"),
                        new Cookie("swift-staff-session", staffA.toString()))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(forgedClockIn)))
            .andExpect(status().isForbidden());

        // Staff A trying to clock out Staff B's shift -> 403
        ClockOutRequest forgedClockOut = new ClockOutRequest(staffBShift.getId(), null, "Forged");
        mockMvc.perform(post("/api/v1/shifts/clock-out")
                .cookie(new Cookie("swift-session-role", "cashier"),
                        new Cookie("swift-staff-session", staffA.toString()))
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(forgedClockOut)))
            .andExpect(status().isForbidden());

        assertTrue(output.getOut().contains("[SECURITY_DENIAL]"));

        // ADMIN accessing Staff B's active shift -> 200
        mockMvc.perform(get("/api/v1/shifts/active/" + staffB)
                .cookie(new Cookie("swift-session-role", "admin"),
                        new Cookie("swift-staff-session", staffA.toString())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.hasActiveShift").value(true));
    }

    // =========================================================================
    // Strict Externalized CORS Policy (Exact-Origin, No Wildcards)
    // =========================================================================

    @Test
    @DisplayName("CORS allows exact configured origin with explicit headers and rejects unknown/wildcard-port origins")
    void corsEnforcesExactOriginsAndExplicitHeaders() throws Exception {
        // Exact allowed origin succeeds
        mockMvc.perform(options("/api/v1/analytics/kpis")
                .header("Origin", "http://localhost:3000")
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "Authorization,Content-Type"))
            .andExpect(status().isOk())
            .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:3000"))
            .andExpect(header().string("Access-Control-Allow-Headers", containsString("Authorization")));

        // Unauthorized external origin is rejected
        mockMvc.perform(options("/api/v1/analytics/kpis")
                .header("Origin", "https://evil.example.com")
                .header("Access-Control-Request-Method", "GET"))
            .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));

        // Unconfigured localhost port is rejected (no http://localhost:* wildcard)
        mockMvc.perform(options("/api/v1/analytics/kpis")
                .header("Origin", "http://localhost:9999")
                .header("Access-Control-Request-Method", "GET"))
            .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    @DisplayName("CORS origin parser strips wildcards and blanks")
    void corsOriginParserRejectsWildcards() {
        List<String> parsed = SecurityConfig.parseAllowedOrigins(
            " https://swift.ph , *, http://localhost:*, https://admin.swift.ph , "
        );
        assertEquals(List.of("https://swift.ph", "https://admin.swift.ph"), parsed);
    }
}
