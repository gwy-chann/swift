package com.swift.modules.admin.controller;

import com.swift.common.security.ExportGovernanceService;
import com.swift.modules.admin.dto.LogSecurityEventRequest;
import com.swift.modules.admin.dto.SecurityAnomalyAlertResponse;
import com.swift.modules.admin.dto.SecurityAuditLogResponse;
import com.swift.modules.admin.service.SecurityAuditService;
import com.swift.modules.auth.security.SwiftUserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/audit/security")
@PreAuthorize("hasRole('ADMIN')")
public class SecurityAuditController {

    private final SecurityAuditService securityAuditService;
    private final ExportGovernanceService exportGovernanceService;

    public SecurityAuditController(
            SecurityAuditService securityAuditService,
            ExportGovernanceService exportGovernanceService
    ) {
        this.securityAuditService = securityAuditService;
        this.exportGovernanceService = exportGovernanceService;
    }

    @GetMapping
    public ResponseEntity<Page<SecurityAuditLogResponse>> getSecurityAuditLogs(
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) String eventType,
            @RequestParam(defaultValue = "false") boolean anomaliesOnly,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime endDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        Page<SecurityAuditLogResponse> logs = securityAuditService.getSecurityAuditLogs(
                severity,
                eventType,
                anomaliesOnly,
                search,
                startDate,
                endDate,
                page,
                size
        );
        return ResponseEntity.ok(logs);
    }

    @GetMapping("/anomalies")
    public ResponseEntity<List<SecurityAnomalyAlertResponse>> getSecurityAnomalies(
            @RequestParam(defaultValue = "2") int repeatThreshold
    ) {
        return ResponseEntity.ok(securityAuditService.getSecurityAnomalies(repeatThreshold));
    }

    @PostMapping
    public ResponseEntity<SecurityAuditLogResponse> logSecurityEvent(
            @Valid @RequestBody LogSecurityEventRequest request,
            Authentication authentication
    ) {
        UUID callerUserId = extractUserId(authentication);
        String callerEmail = extractUserEmail(authentication);

        SecurityAuditLogResponse response = securityAuditService.logSecurityEvent(
                request,
                callerUserId,
                callerEmail
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<String> exportSecurityAuditLogs(
            @RequestParam(defaultValue = "csv") String format,
            @RequestParam(required = false) String severity,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime endDate,
            Authentication authentication,
            HttpServletRequest request
    ) {
        LocalDate startLocal = startDate != null ? startDate.toLocalDate() : null;
        LocalDate endLocal = endDate != null ? endDate.toLocalDate() : null;
        String normalizedFormat = "json".equalsIgnoreCase(format) ? "json" : "csv";
        String exportType = "json".equals(normalizedFormat) ? "security_audit_json" : "security_audit_csv";

        Map<String, Object> filters = new LinkedHashMap<>();
        filters.put("format", normalizedFormat);
        if (severity != null) filters.put("severity", severity);
        if (search != null) filters.put("search", search);

        exportGovernanceService.validateAndConsumeQuota(
                exportType,
                authentication,
                request,
                startLocal,
                endLocal,
                null,
                filters
        );

        int maxRows = exportGovernanceService.getMaxRows();
        SecurityAuditService.AuditExportPayload payload = securityAuditService.exportSecurityAuditLogsBounded(
                normalizedFormat,
                severity,
                search,
                startDate,
                endDate,
                maxRows
        );

        Map<String, Object> dateRange = new LinkedHashMap<>();
        dateRange.put("start_date", startDate != null ? startDate.toString() : null);
        dateRange.put("end_date", endDate != null ? endDate.toString() : null);

        exportGovernanceService.recordExportCompleted(
                exportType,
                normalizedFormat,
                authentication,
                request,
                dateRange,
                filters,
                payload.rowCount(),
                payload.truncated()
        );

        if ("json".equals(normalizedFormat)) {
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_JSON)
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"security-audit-logs.json\"")
                    .header("X-Export-Row-Count", String.valueOf(payload.rowCount()))
                    .header("X-Export-Row-Cap", String.valueOf(maxRows))
                    .header("X-Export-Truncated", String.valueOf(payload.truncated()))
                    .body(payload.data());
        }

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"security-audit-logs.csv\"")
                .header("X-Export-Row-Count", String.valueOf(payload.rowCount()))
                .header("X-Export-Row-Cap", String.valueOf(maxRows))
                .header("X-Export-Truncated", String.valueOf(payload.truncated()))
                .body(payload.data());
    }

    private UUID extractUserId(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof SwiftUserPrincipal principal) {
            return principal.getId();
        }
        return null;
    }

    private String extractUserEmail(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof SwiftUserPrincipal principal) {
            return principal.getEmail();
        }
        return authentication != null ? authentication.getName() : "admin@swift.ph";
    }
}
