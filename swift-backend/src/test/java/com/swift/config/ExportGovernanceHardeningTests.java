package com.swift.config;

import com.swift.common.security.CsvFormulaSanitizer;
import com.swift.common.security.ExportGovernanceService;
import com.swift.modules.auth.model.SecurityAuditLog;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Security verification suite for SIAA-144 / [SEC-08]:
 * Data Export Governance, Anti-Exfiltration Quotas & Admin-Only CSV Downloads.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ExportGovernanceHardeningTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ExportGovernanceService exportGovernanceService;

    @Autowired
    private SecurityAuditLogRepository auditLogRepository;

    @BeforeEach
    void setUp() {
        exportGovernanceService.resetQuotaState();
        auditLogRepository.deleteAll();
    }

    // -------------------------------------------------------------------------
    // Scenario 1: Unauthenticated & Non-Admin Export Attempts Denied + Audited
    // -------------------------------------------------------------------------

    @Test
    @DisplayName("Scenario 1a: Unauthenticated request to accounting-csv returns 401 and logs DATA_EXPORT_DENIED")
    void unauthenticatedAccountingCsvExportIsDeniedAndAudited() throws Exception {
        mockMvc.perform(get("/api/v1/analytics/accounting-csv")
                .header("User-Agent", "ExfilBot/1.0")
                .header("X-Forwarded-For", "203.0.113.45"))
            .andExpect(status().isUnauthorized())
            .andExpect(content().string(not(containsString("Category,Units Sold"))));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(
            logs.stream().anyMatch(l ->
                ExportGovernanceService.ACTION_EXPORT_DENIED.equals(l.getAction())
                && "security_alert".equals(l.getSeverity())
                && "203.0.113.45".equals(l.getTerminalIp())
            ),
            "Expected DATA_EXPORT_DENIED security_alert audit log for 401 attempt"
        );
    }

    @Test
    @WithMockUser(username = "cashier@swift.ph", roles = {"CASHIER"})
    @DisplayName("Scenario 1b: CASHIER request to accounting-csv returns 403 and logs DATA_EXPORT_DENIED")
    void cashierAccountingCsvExportIsDeniedAndAudited() throws Exception {
        mockMvc.perform(get("/api/v1/analytics/accounting-csv")
                .header("User-Agent", "POS-Terminal-01"))
            .andExpect(status().isForbidden())
            .andExpect(content().string(not(containsString("Category,Units Sold"))));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(
            logs.stream().anyMatch(l ->
                ExportGovernanceService.ACTION_EXPORT_DENIED.equals(l.getAction())
                && "security_alert".equals(l.getSeverity())
                && "cashier@swift.ph".equals(l.getUserEmail())
            ),
            "Expected DATA_EXPORT_DENIED audit log for CASHIER 403 attempt"
        );
    }

    @Test
    @WithMockUser(username = "mechanic@swift.ph", roles = {"MECHANIC"})
    @DisplayName("Scenario 1c: MECHANIC request to security audit export returns 403 and logs DATA_EXPORT_DENIED")
    void mechanicSecurityAuditExportIsDeniedAndAudited() throws Exception {
        mockMvc.perform(get("/api/v1/admin/audit/security/export"))
            .andExpect(status().isForbidden());

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(
            logs.stream().anyMatch(l ->
                ExportGovernanceService.ACTION_EXPORT_DENIED.equals(l.getAction())
                && "mechanic@swift.ph".equals(l.getUserEmail())
            ),
            "Expected DATA_EXPORT_DENIED audit log for MECHANIC 403 attempt"
        );
    }

    @Test
    @WithMockUser(username = "clerk@swift.ph", roles = {"INVENTORY_CLERK"})
    @DisplayName("Scenario 1d: INVENTORY_CLERK request to benchmark-csv returns 403 and logs DATA_EXPORT_DENIED")
    void clerkBenchmarkCsvExportIsDeniedAndAudited() throws Exception {
        mockMvc.perform(get("/api/v1/analytics/benchmark-csv").param("rows", "100"))
            .andExpect(status().isForbidden());

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(
            logs.stream().anyMatch(l ->
                ExportGovernanceService.ACTION_EXPORT_DENIED.equals(l.getAction())
                && "clerk@swift.ph".equals(l.getUserEmail())
            ),
            "Expected DATA_EXPORT_DENIED audit log for INVENTORY_CLERK 403 attempt"
        );
    }

    // -------------------------------------------------------------------------
    // Scenario 2: Formula-Injection Neutralization & Admin Export Auditing
    // -------------------------------------------------------------------------

    @Test
    @DisplayName("Scenario 2a: CsvFormulaSanitizer neutralizes =, +, -, @, TAB, CR, and leading-space formulas")
    void csvFormulaSanitizerNeutralizesDangerousPayloads() {
        assertEquals("'=CMD|' /C calc'!A0", CsvFormulaSanitizer.sanitizeCell("=CMD|' /C calc'!A0"));
        assertEquals("'+1+1", CsvFormulaSanitizer.sanitizeCell("+1+1"));
        assertEquals("'-2+3", CsvFormulaSanitizer.sanitizeCell("-2+3"));
        assertEquals("'@SUM(A1:A10)", CsvFormulaSanitizer.sanitizeCell("@SUM(A1:A10)"));
        assertEquals("' =HYPERLINK(\"http://evil\")", CsvFormulaSanitizer.neutralize(" =HYPERLINK(\"http://evil\")"));
        assertEquals("'\t=1+1", CsvFormulaSanitizer.neutralize("\t=1+1"));
        assertEquals("\"'=SUM(A1,B1)\"", CsvFormulaSanitizer.sanitizeCell("=SUM(A1,B1)"));
        assertEquals("Fluids & Lubricants", CsvFormulaSanitizer.sanitizeCell("Fluids & Lubricants"));
    }

    @Test
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    @DisplayName("Scenario 2b: Legitimate ADMIN accounting CSV export succeeds, sets cap headers, and logs DATA_EXPORT_COMPLETED")
    void adminAccountingCsvExportSucceedsAndPersistsAuditLog() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/analytics/accounting-csv")
                .param("period", "daily")
                .param("startDate", "2026-12-01")
                .param("endDate", "2026-12-08")
                .header("X-Forwarded-For", "198.51.100.10")
                .header("User-Agent", "Mozilla/5.0 SWIFT-Admin"))
            .andExpect(status().isOk())
            .andExpect(header().string("X-Export-Row-Cap", "10000"))
            .andExpect(header().string("X-Export-Truncated", "false"))
            .andReturn();

        mockMvc.perform(asyncDispatch(result))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("Category,Units Sold,Gross Revenue,COGS,Net Profit,Margin %")));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        SecurityAuditLog completed = logs.stream()
            .filter(l -> ExportGovernanceService.ACTION_EXPORT_COMPLETED.equals(l.getAction()))
            .findFirst()
            .orElseThrow(() -> new AssertionError("Expected DATA_EXPORT_COMPLETED audit record"));

        assertEquals("info", completed.getSeverity());
        assertEquals("admin@swift.ph", completed.getUserEmail());
        assertEquals("198.51.100.10", completed.getTerminalIp());
        assertEquals("accounting_csv", completed.getMetadata().get("export_type"));
        assertEquals("Mozilla/5.0 SWIFT-Admin", completed.getMetadata().get("user_agent"));
        assertNotNull(completed.getMetadata().get("row_count"));
        assertNotNull(completed.getMetadata().get("date_range"));
    }

    @Test
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    @DisplayName("Scenario 2c: Security audit CSV export neutralizes formula-injection payloads in stored actions")
    void securityAuditCsvExportNeutralizesFormulas() throws Exception {
        auditLogRepository.save(new SecurityAuditLog(
            null,
            "attacker@swift.ph",
            "=cmd|' /C calc'!A0",
            "warning",
            "10.0.0.5",
            Map.of("note", "@SUM(1+1)")
        ));

        mockMvc.perform(get("/api/v1/admin/audit/security/export").param("format", "csv"))
            .andExpect(status().isOk())
            .andExpect(content().string(containsString("'=cmd|' /C calc'!A0")));
    }

    // -------------------------------------------------------------------------
    // Scenario 3 & 4: Date-Range Bounds, Row Ceiling & Hourly Quota (HTTP 429)
    // -------------------------------------------------------------------------

    @Test
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    @DisplayName("Scenario 3: Exceeding 10 exports/hour returns HTTP 429 with Retry-After and logs DATA_EXPORT_DENIED")
    void adminExceedingHourlyQuotaReturns429AndLogsDenial() throws Exception {
        for (int i = 0; i < 10; i++) {
            MvcResult res = mockMvc.perform(get("/api/v1/analytics/accounting-csv").param("period", "daily"))
                .andExpect(status().isOk())
                .andReturn();
            mockMvc.perform(asyncDispatch(res)).andExpect(status().isOk());
        }

        // 11th export within 1 hour must be rejected with HTTP 429
        mockMvc.perform(get("/api/v1/analytics/accounting-csv").param("period", "daily"))
            .andExpect(status().isTooManyRequests())
            .andExpect(header().exists("Retry-After"))
            .andExpect(jsonPath("$.error", is("EXPORT_QUOTA_EXCEEDED")));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(
            logs.stream().anyMatch(l ->
                ExportGovernanceService.ACTION_EXPORT_DENIED.equals(l.getAction())
                && "security_alert".equals(l.getSeverity())
                && "EXPORT_QUOTA_EXCEEDED".equals(l.getMetadata().get("reason"))
            ),
            "Expected DATA_EXPORT_DENIED audit log on 429 quota breach"
        );
    }

    @Test
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    @DisplayName("Scenario 4a: Date range exceeding 366 days is rejected with HTTP 400 and audited")
    void excessiveDateRangeIsRejectedWith400() throws Exception {
        mockMvc.perform(get("/api/v1/analytics/accounting-csv")
                .param("startDate", "2024-01-01")
                .param("endDate", "2026-12-08"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error", is("EXPORT_DATE_RANGE_EXCEEDED")));

        List<SecurityAuditLog> logs = auditLogRepository.findAll();
        assertTrue(
            logs.stream().anyMatch(l ->
                ExportGovernanceService.ACTION_EXPORT_DENIED.equals(l.getAction())
                && "EXPORT_DATE_RANGE_EXCEEDED".equals(l.getMetadata().get("reason"))
            )
        );
    }

    @Test
    @WithMockUser(username = "admin@swift.ph", roles = {"ADMIN"})
    @DisplayName("Scenario 4b: Benchmark CSV request exceeding 10,000 rows is rejected with HTTP 400")
    void benchmarkCsvExceedingMaxRowsIsRejectedWith400() throws Exception {
        mockMvc.perform(get("/api/v1/analytics/benchmark-csv")
                .param("rows", "50000"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error", is("EXPORT_ROW_CAP_EXCEEDED")));
    }
}
