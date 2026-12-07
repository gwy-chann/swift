package com.swift.config;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * SIAA-140 Scenario 3: Verifies production exposure posture when SpringDoc is disabled
 * and Actuator health details are restricted to authorized ADMIN principals.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
    "springdoc.api-docs.enabled=false",
    "springdoc.swagger-ui.enabled=false",
    "management.endpoint.health.show-details=when_authorized",
    "management.endpoint.health.roles=ADMIN"
})
class ProdExposureHardeningTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    @DisplayName("Scenario 3: Swagger UI and OpenAPI docs return HTTP 404 when disabled in prod")
    void swaggerAndOpenApiReturn404InProd() throws Exception {
        mockMvc.perform(get("/swagger-ui/index.html"))
            .andExpect(status().isNotFound());

        mockMvc.perform(get("/swagger-ui.html"))
            .andExpect(status().isNotFound());

        mockMvc.perform(get("/v3/api-docs"))
            .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Scenario 3: Non-health actuator endpoints return 401 unauthenticated and 403 for non-admin")
    void nonHealthActuatorEndpointsLockedDown() throws Exception {
        // Unauthenticated -> 401
        mockMvc.perform(get("/actuator/metrics").accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401));

        mockMvc.perform(get("/actuator/prometheus"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401));

        // Non-admin -> 403
        mockMvc.perform(get("/actuator/metrics")
                .cookie(new Cookie("swift-session-role", "cashier"),
                        new Cookie("swift-staff-session", UUID.randomUUID().toString()))
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(get("/actuator/prometheus")
                .cookie(new Cookie("swift-session-role", "mechanic"),
                        new Cookie("swift-staff-session", UUID.randomUUID().toString())))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.status").value(403));
    }

    @Test
    @DisplayName("Scenario 3: /actuator/health returns only {status: UP} without DB/disk details for unauthenticated callers")
    void actuatorHealthHidesDetailsFromUnauthenticated() throws Exception {
        mockMvc.perform(get("/actuator/health").accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("UP"))
            .andExpect(jsonPath("$.components").doesNotExist())
            .andExpect(jsonPath("$.details").doesNotExist());

        // Authorized ADMIN receives component health details
        mockMvc.perform(get("/actuator/health")
                .cookie(new Cookie("swift-session-role", "admin"),
                        new Cookie("swift-staff-session", UUID.randomUUID().toString()))
                .accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("UP"))
            .andExpect(jsonPath("$.components").exists());
    }
}
