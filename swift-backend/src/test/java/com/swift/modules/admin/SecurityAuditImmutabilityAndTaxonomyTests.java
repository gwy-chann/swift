package com.swift.modules.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.swift.common.security.SecurityEventType;
import com.swift.modules.admin.dto.LogSecurityEventRequest;
import com.swift.modules.auth.model.SecurityAuditLog;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@SuppressWarnings("java:S1313")
class SecurityAuditImmutabilityAndTaxonomyTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SecurityAuditLogRepository auditLogRepository;

    @BeforeEach
    void setUp() {
        auditLogRepository.deleteAll();
    }

    @Test
    @DisplayName("Canonical SecurityEventType enum includes all 7 standardized security event types and EXPORT_DENIED alias")
    void testCanonicalTaxonomyEnum() {
        assertEquals(SecurityEventType.AUTH_FAILURE, SecurityEventType.fromRaw("AUTH_FAILURE"));
        assertEquals(SecurityEventType.BRUTE_FORCE_LOCKOUT, SecurityEventType.fromRaw("BRUTE_FORCE_LOCKOUT"));
        assertEquals(SecurityEventType.RBAC_DENIED, SecurityEventType.fromRaw("RBAC_DENIED"));
        assertEquals(SecurityEventType.ADMIN_ELEVATION, SecurityEventType.fromRaw("ADMIN_ELEVATION"));
        assertEquals(SecurityEventType.ROLE_CHANGED, SecurityEventType.fromRaw("ROLE_CHANGED"));
        assertEquals(SecurityEventType.DATA_EXPORT_COMPLETED, SecurityEventType.fromRaw("DATA_EXPORT_COMPLETED"));
        assertEquals(SecurityEventType.DATA_EXPORT_DENIED, SecurityEventType.fromRaw("DATA_EXPORT_DENIED"));
        assertEquals(SecurityEventType.DATA_EXPORT_DENIED, SecurityEventType.fromRaw("EXPORT_DENIED"));

        assertTrue(SecurityEventType.BRUTE_FORCE_LOCKOUT.isHighSeverityAnomaly());
        assertTrue(SecurityEventType.RBAC_DENIED.isHighSeverityAnomaly());
        assertTrue(SecurityEventType.DATA_EXPORT_DENIED.isHighSeverityAnomaly());
        assertFalse(SecurityEventType.DATA_EXPORT_COMPLETED.isHighSeverityAnomaly());
    }

    @Test
    @DisplayName("Scenario 1: Audit controller exposes no PUT/PATCH/DELETE mutation endpoints (append-only API)")
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    void testMutationHttpVerbsRejected() throws Exception {
        mockMvc.perform(delete("/api/v1/admin/audit/security"))
                .andExpect(status().isMethodNotAllowed());

        mockMvc.perform(put("/api/v1/admin/audit/security")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isMethodNotAllowed());
    }

    @Test
    @DisplayName("Scenario 2a: Non-admin roles receive 403 Forbidden on security audit & anomalies endpoints and persist RBAC_DENIED")
    @WithMockUser(username = "cashier@swift.ph", roles = {"CASHIER"})
    void testNonAdminDeniedAndLogsRbacDenied() throws Exception {
        mockMvc.perform(get("/api/v1/admin/audit/security"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/admin/audit/security/anomalies"))
                .andExpect(status().isForbidden());

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(
                logs.stream().anyMatch(l ->
                        "RBAC_DENIED".equals(l.getEventType())
                                && "security_alert".equals(l.getSeverity())
                                && "/api/v1/admin/audit/security".equals(l.getTargetResource())
                ),
                "Expected RBAC_DENIED audit log when CASHIER attempted to read security audit logs"
        );
    }

    @Test
    @DisplayName("Scenario 2b: Admin can filter by eventType/anomaliesOnly and retrieve aggregated anomaly alerts")
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    void testAdminFilterByEventTypeAndAnomalyAggregation() throws Exception {
        SecurityAuditLog lockout1 = new SecurityAuditLog(
                UUID.randomUUID(), "intruder@swift.ph", "BRUTE_FORCE_LOCKOUT",
                "BRUTE_FORCE_LOCKOUT", "/api/v1/staff/kiosk-auth",
                "security_alert", "192.168.1.55", Map.of("attempts", 6)
        );
        SecurityAuditLog lockout2 = new SecurityAuditLog(
                UUID.randomUUID(), "intruder@swift.ph", "BRUTE_FORCE_LOCKOUT",
                "BRUTE_FORCE_LOCKOUT", "/api/v1/staff/kiosk-auth",
                "security_alert", "192.168.1.55", Map.of("attempts", 7)
        );
        SecurityAuditLog exportOk = new SecurityAuditLog(
                UUID.randomUUID(), "admin@swift.ph", "DATA_EXPORT_COMPLETED",
                "DATA_EXPORT_COMPLETED", "accounting_csv",
                "info", "192.168.1.100", Map.of("row_count", 15)
        );
        auditLogRepository.saveAll(List.of(lockout1, lockout2, exportOk));

        mockMvc.perform(get("/api/v1/admin/audit/security?eventType=BRUTE_FORCE_LOCKOUT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].eventType", is("BRUTE_FORCE_LOCKOUT")))
                .andExpect(jsonPath("$.content[0].targetResource", is("/api/v1/staff/kiosk-auth")));

        mockMvc.perform(get("/api/v1/admin/audit/security?anomaliesOnly=true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)));

        mockMvc.perform(get("/api/v1/admin/audit/security/anomalies?repeatThreshold=2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].eventType", is("BRUTE_FORCE_LOCKOUT")))
                .andExpect(jsonPath("$[0].count", is(2)))
                .andExpect(jsonPath("$[0].actors", hasItem("intruder@swift.ph")))
                .andExpect(jsonPath("$[0].terminalIps", hasItem("192.168.1.55")))
                .andExpect(jsonPath("$[0].targetResources", hasItem("/api/v1/staff/kiosk-auth")));
    }

    @Test
    @DisplayName("POST /api/v1/admin/audit/security normalizes explicit canonical eventType and targetResource")
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    void testPostEventWithCanonicalTaxonomy() throws Exception {
        LogSecurityEventRequest req = new LogSecurityEventRequest(
                "Changed role for mike.morales@swift.ph to inventory_clerk",
                "warning",
                "192.168.1.100",
                Map.of("targetUserEmail", "mike.morales@swift.ph"),
                "admin@swift.ph",
                "ROLE_CHANGED",
                "mike.morales@swift.ph"
        );

        mockMvc.perform(post("/api/v1/admin/audit/security")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.eventType", is("ROLE_CHANGED")))
                .andExpect(jsonPath("$.targetResource", is("mike.morales@swift.ph")));
    }
}
