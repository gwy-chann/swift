package com.swift.config;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.anyOf;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * SIAA-146 ([SEC-10]): Comprehensive Spring Boot MockMvc Security Matrix Regression Suite.
 *
 * Verifies 401/403/200 authorization expectations across all 13 Spring controllers,
 * Actuator endpoints, and Swagger/OpenAPI endpoints for:
 *   - unauthenticated (anon)
 *   - CASHIER
 *   - MECHANIC
 *   - INVENTORY_CLERK
 *   - ADMIN
 *
 * Also introspects Spring's RequestMappingHandlerMapping so newly added /api/v1/**
 * controllers cannot bypass the security regression matrix without explicit review.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityMatrixRegressionTests {

    private static final List<String> ALL_NON_ADMIN_ROLES = List.of(
        "cashier",
        "mechanic",
        "inventory_clerk"
    );

    private static final List<String> AUDITED_API_PREFIXES = List.of(
        "/api/v1/admin/audit/security",
        "/api/v1/admin/users",
        "/api/v1/admin/products",
        "/api/v1/analytics",
        "/api/v1/auth",
        "/api/v1/staff",
        "/api/v1/inventory",
        "/api/v1/motomatcher",
        "/api/v1/pos",
        "/api/v1/pricing/rules",
        "/api/v1/services/labor",
        "/api/v1/shifts"
    );

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    private static Cookie[] sessionCookies(String role, UUID staffId) {
        return new Cookie[] {
            new Cookie("swift-session-role", role),
            new Cookie("swift-staff-session", staffId.toString())
        };
    }

    // =========================================================================
    // 1. ADMIN-Only Endpoints (Admin, Analytics, Audit, Catalog, Actuator, Swagger)
    //    anon -> 401 | cashier/mechanic/inventory_clerk -> 403 | admin -> 200
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {
        "/api/v1/admin/audit/security",
        "/api/v1/admin/audit/security/anomalies",
        "/api/v1/admin/audit/security/export",
        "/api/v1/admin/users",
        "/api/v1/admin/products",
        "/api/v1/analytics/kpis",
        "/api/v1/analytics/revenue-trend",
        "/api/v1/analytics/category-pnl",
        "/api/v1/analytics/service-bays",
        "/api/v1/analytics/accounting-csv",
        "/api/v1/analytics/benchmark-csv",
        "/actuator/metrics",
        "/actuator/prometheus",
        "/v3/api-docs",
        "/swagger-ui/index.html"
    })
    @DisplayName("Admin-only endpoints enforce 401 (anon), 403 (cashier/mechanic/inventory_clerk), and authorized pass-through (admin)")
    void adminOnlyEndpointsEnforceFullRoleMatrix(String uri) throws Exception {
        // Unauthenticated -> 401
        mockMvc.perform(get(uri).accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401));

        // Non-admin roles -> 403
        for (String role : ALL_NON_ADMIN_ROLES) {
            mockMvc.perform(get(uri)
                    .cookie(sessionCookies(role, UUID.randomUUID()))
                    .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
        }

        // ADMIN -> authorized (never 401 or 403)
        mockMvc.perform(get(uri)
                .cookie(sessionCookies("admin", UUID.randomUUID()))
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().is(not(anyOf(is(401), is(403)))));
    }

    // =========================================================================
    // 2. POS Endpoints (ADMIN & CASHIER -> 200; MECHANIC & INVENTORY_CLERK -> 403; anon -> 401)
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {
        "/api/v1/pos/transactions",
        "/api/v1/pos/services"
    })
    @DisplayName("POS endpoints enforce 401 (anon), 403 (mechanic/inventory_clerk), and 200 (cashier/admin)")
    void posEndpointsEnforceRoleMatrix(String uri) throws Exception {
        // anon -> 401
        mockMvc.perform(get(uri).accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isUnauthorized());

        // mechanic & inventory_clerk -> 403
        for (String forbiddenRole : List.of("mechanic", "inventory_clerk")) {
            mockMvc.perform(get(uri)
                    .cookie(sessionCookies(forbiddenRole, UUID.randomUUID()))
                    .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden());
        }

        // cashier & admin -> 200
        for (String allowedRole : List.of("cashier", "admin")) {
            mockMvc.perform(get(uri)
                    .cookie(sessionCookies(allowedRole, UUID.randomUUID()))
                    .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());
        }
    }

    // =========================================================================
    // 3. Authenticated Operational Endpoints (anon -> 401; authenticated staff/admin -> authorized)
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {
        "/api/v1/inventory/stock-adjust/logs",
        "/api/v1/pricing/rules",
        "/api/v1/staff/attendance-history"
    })
    @DisplayName("Operational GET endpoints reject anon with 401 and permit authenticated staff roles")
    void operationalGetEndpointsRequireAuthentication(String uri) throws Exception {
        mockMvc.perform(get(uri).accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401));

        for (String role : List.of("cashier", "mechanic", "inventory_clerk", "admin")) {
            mockMvc.perform(get(uri)
                    .cookie(sessionCookies(role, UUID.randomUUID()))
                    .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().is(not(anyOf(is(401), is(403)))));
        }
    }

    @ParameterizedTest
    @CsvSource({
        "POST, /api/v1/motomatcher/rules",
        "POST, /api/v1/services/labor",
        "DELETE, /api/v1/services/labor/00000000-0000-0000-0000-000000000001",
        "POST, /api/v1/inventory/stock-adjust",
        "POST, /api/v1/shifts/clock-in",
        "POST, /api/v1/pos/checkout"
    })
    @DisplayName("Mutating operational endpoints reject unauthenticated callers with 401")
    void mutatingOperationalEndpointsRejectUnauthenticated(String method, String uri) throws Exception {
        var request = "DELETE".equals(method)
            ? delete(uri).accept(MediaType.APPLICATION_JSON)
            : post(uri).contentType(MediaType.APPLICATION_JSON).content("{}");

        mockMvc.perform(request)
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401));
    }

    // =========================================================================
    // 4. Explicitly Public Endpoints (Health, Auth CSRF, Public Read-Only Catalog)
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {
        "/actuator/health",
        "/api/v1/auth/csrf",
        "/api/v1/motomatcher/models",
        "/api/v1/services/labor"
    })
    @DisplayName("Explicitly public health, CSRF, and read-only catalog endpoints return 200 without auth")
    void publicEndpointsRemainAccessible(String uri) throws Exception {
        mockMvc.perform(get(uri).accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Public pricecheck endpoint is reachable without auth (not blocked by 401/403)")
    void publicPriceCheckEndpointIsNotBlockedByAuth() throws Exception {
        mockMvc.perform(get("/api/v1/inventory/pricecheck?sku=NONEXISTENT-SKU")
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().is(not(anyOf(is(401), is(403)))));
    }

    // =========================================================================
    // 5. Endpoint Discovery Guard: Zero Unaudited /api/v1/** Controllers
    // =========================================================================

    @Test
    @DisplayName("Every registered /api/v1/** controller mapping is covered by the audited security matrix prefixes")
    void everyRegisteredApiEndpointIsCoveredBySecurityMatrix() {
        Set<String> uncoveredPaths = new TreeSet<>();
        Set<String> discoveredApiPaths = new TreeSet<>();

        handlerMapping.getHandlerMethods().keySet().forEach(info -> {
            for (String pattern : info.getPatternValues()) {
                if (pattern.startsWith("/api/v1/")) {
                    discoveredApiPaths.add(pattern);
                    boolean covered = AUDITED_API_PREFIXES.stream().anyMatch(pattern::startsWith);
                    if (!covered) {
                        uncoveredPaths.add(pattern);
                    }
                }
            }
        });

        assertTrue(
            discoveredApiPaths.size() >= 25,
            "Expected at least 25 registered /api/v1/** mappings across 13 controllers, found: " + discoveredApiPaths.size()
        );
        assertTrue(
            uncoveredPaths.isEmpty(),
            "Unaudited /api/v1/** endpoint(s) detected outside SecurityMatrixRegressionTests: " + uncoveredPaths
                + ". Add explicit RBAC rules in SecurityConfig and register them in SecurityMatrixRegressionTests."
        );
    }
}
