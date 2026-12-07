package com.swift.common.security;

import com.swift.modules.admin.dto.LogSecurityEventRequest;
import com.swift.modules.admin.service.SecurityAuditService;
import com.swift.modules.auth.security.SwiftUserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Centralized anti-exfiltration governance service enforcing date-range caps, row ceilings,
 * per-admin sliding-window rate quotas, and mandatory forensic audit logging (SIAA-144 / [SEC-08]).
 */
@Service
public class ExportGovernanceService {

    private static final Logger log = LoggerFactory.getLogger(ExportGovernanceService.class);
    private static final long QUOTA_WINDOW_SECONDS = 3600L;

    public static final String ACTION_EXPORT_COMPLETED = "DATA_EXPORT_COMPLETED";
    public static final String ACTION_EXPORT_DENIED = "DATA_EXPORT_DENIED";

    private final ExportGovernanceProperties properties;
    private final SecurityAuditService securityAuditService;
    private final ConcurrentHashMap<String, Deque<Instant>> actorExportWindows = new ConcurrentHashMap<>();

    public ExportGovernanceService(
            ExportGovernanceProperties properties,
            SecurityAuditService securityAuditService
    ) {
        this.properties = properties;
        this.securityAuditService = securityAuditService;
    }

    public int getMaxRows() {
        return properties.getMaxRows();
    }

    public int getMaxDateRangeDays() {
        return properties.getMaxDateRangeDays();
    }

    public int getMaxExportsPerHour() {
        return properties.getMaxExportsPerHour();
    }

    public boolean isExportUri(String uri) {
        if (uri == null || uri.isBlank()) {
            return false;
        }
        String normalized = uri.toLowerCase();
        return normalized.contains("/accounting-csv")
                || normalized.contains("/benchmark-csv")
                || normalized.endsWith("/export")
                || normalized.endsWith("-csv");
    }

    /**
     * Validates date bounds, optional requested row ceiling, and consumes 1 slot from the actor's
     * hourly sliding-window export quota. Throws 400 or 429 exceptions and logs DATA_EXPORT_DENIED on breach.
     */
    public void validateAndConsumeQuota(
            String exportType,
            Authentication auth,
            HttpServletRequest request,
            LocalDate startDate,
            LocalDate endDate,
            Integer requestedRows,
            Map<String, Object> filters
    ) {
        if (startDate != null && endDate != null) {
            if (startDate.isAfter(endDate)) {
                recordExportDeniedInternal(
                        exportType, auth, request, 400, "INVALID_EXPORT_DATE_RANGE", "warning", filters
                );
                throw new ExportValidationException(
                        "INVALID_EXPORT_DATE_RANGE",
                        "Export startDate must not be after endDate."
                );
            }
            long spanDays = ChronoUnit.DAYS.between(startDate, endDate);
            if (spanDays > properties.getMaxDateRangeDays()) {
                recordExportDeniedInternal(
                        exportType, auth, request, 400, "EXPORT_DATE_RANGE_EXCEEDED", "warning", filters
                );
                throw new ExportValidationException(
                        "EXPORT_DATE_RANGE_EXCEEDED",
                        "Export date range exceeds maximum allowed window of " + properties.getMaxDateRangeDays() + " days."
                );
            }
        }

        if (requestedRows != null && (requestedRows < 1 || requestedRows > properties.getMaxRows())) {
            recordExportDeniedInternal(
                    exportType, auth, request, 400, "EXPORT_ROW_CAP_EXCEEDED", "warning", filters
            );
            throw new ExportValidationException(
                    "EXPORT_ROW_CAP_EXCEEDED",
                    "Requested export row count must be between 1 and " + properties.getMaxRows() + "."
            );
        }

        String actorKey = resolveActorKey(auth);
        Instant now = Instant.now();
        Instant windowCutoff = now.minusSeconds(QUOTA_WINDOW_SECONDS);

        Deque<Instant> timestamps = actorExportWindows.computeIfAbsent(actorKey, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(windowCutoff)) {
                timestamps.pollFirst();
            }

            if (timestamps.size() >= properties.getMaxExportsPerHour()) {
                Instant oldest = timestamps.peekFirst();
                long elapsed = oldest != null ? Duration.between(oldest, now).getSeconds() : 0L;
                long retryAfter = Math.max(1L, QUOTA_WINDOW_SECONDS - elapsed);

                recordExportDeniedInternal(
                        exportType, auth, request, 429, "EXPORT_QUOTA_EXCEEDED", "security_alert", filters
                );
                throw new ExportQuotaExceededException(
                        "Export rate quota exceeded. Maximum " + properties.getMaxExportsPerHour()
                                + " exports per hour allowed.",
                        retryAfter
                );
            }

            timestamps.addLast(now);
        }
    }

    /**
     * Persists a DATA_EXPORT_COMPLETED audit event with full forensic context.
     */
    public void recordExportCompleted(
            String exportType,
            String format,
            Authentication auth,
            HttpServletRequest request,
            Map<String, Object> dateRange,
            Map<String, Object> filters,
            int rowCount,
            boolean truncated
    ) {
        UUID actorId = extractUserId(auth);
        String actorEmail = extractUserEmail(auth);
        String clientIp = extractClientIp(request);
        String userAgent = extractUserAgent(request);

        Map<String, Object> metadata = new LinkedHashMap<>();
        metadata.put("event_type", ACTION_EXPORT_COMPLETED);
        metadata.put("export_type", exportType);
        metadata.put("format", format);
        metadata.put("actor_id", actorId != null ? actorId.toString() : null);
        metadata.put("actor_role", extractRoles(auth));
        metadata.put("user_agent", userAgent);
        metadata.put("endpoint", request != null ? request.getRequestURI() : "");
        metadata.put("date_range", dateRange != null ? dateRange : Map.of());
        metadata.put("filters", filters != null ? filters : Map.of());
        metadata.put("row_count", rowCount);
        metadata.put("truncated", truncated);

        safeLogSecurityEvent(
                new LogSecurityEventRequest(ACTION_EXPORT_COMPLETED, "info", clientIp, metadata, actorEmail),
                actorId,
                actorEmail
        );
    }

    /**
     * Persists a DATA_EXPORT_DENIED audit event from the HTTP security filter chain (401/403).
     */
    public void recordHttpExportDenied(
            HttpServletRequest request,
            Authentication auth,
            int statusCode,
            String reason
    ) {
        String uri = request != null ? request.getRequestURI() : "";
        String exportType = inferExportType(uri);
        recordExportDeniedInternal(exportType, auth, request, statusCode, reason, "security_alert", Map.of());
    }

    /**
     * Clears sliding-window quota counters (for deterministic test isolation).
     */
    public void resetQuotaState() {
        actorExportWindows.clear();
    }

    private void recordExportDeniedInternal(
            String exportType,
            Authentication auth,
            HttpServletRequest request,
            int statusCode,
            String reason,
            String severity,
            Map<String, Object> filters
    ) {
        UUID actorId = extractUserId(auth);
        String actorEmail = extractUserEmail(auth);
        String clientIp = extractClientIp(request);
        String userAgent = extractUserAgent(request);

        Map<String, Object> metadata = new LinkedHashMap<>();
        metadata.put("event_type", ACTION_EXPORT_DENIED);
        metadata.put("export_type", exportType);
        metadata.put("reason", reason);
        metadata.put("status_code", statusCode);
        metadata.put("actor_id", actorId != null ? actorId.toString() : null);
        metadata.put("actor_role", extractRoles(auth));
        metadata.put("user_agent", userAgent);
        metadata.put("endpoint", request != null ? request.getRequestURI() : "");
        metadata.put("filters", filters != null ? filters : Map.of());
        metadata.put("row_count", 0);

        safeLogSecurityEvent(
                new LogSecurityEventRequest(ACTION_EXPORT_DENIED, severity, clientIp, metadata, actorEmail),
                actorId,
                actorEmail
        );
    }

    private void safeLogSecurityEvent(LogSecurityEventRequest auditReq, UUID actorId, String actorEmail) {
        try {
            securityAuditService.logSecurityEvent(auditReq, actorId, actorEmail);
        } catch (Exception ex) {
            log.error("[EXPORT_AUDIT_ERROR] Failed to persist {} audit log: {}", auditReq.action(), ex.getMessage());
        }
    }

    private String resolveActorKey(Authentication auth) {
        UUID actorId = extractUserId(auth);
        if (actorId != null) {
            return actorId.toString();
        }
        return extractUserEmail(auth).toLowerCase();
    }

    private UUID extractUserId(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof SwiftUserPrincipal principal) {
            return principal.getId();
        }
        return null;
    }

    private String extractUserEmail(Authentication auth) {
        if (auth != null && auth.getPrincipal() instanceof SwiftUserPrincipal principal) {
            return principal.getEmail();
        }
        if (auth != null && auth.getName() != null && !auth.getName().isBlank()) {
            return auth.getName();
        }
        return "anonymous";
    }

    private String extractRoles(Authentication auth) {
        if (auth == null || auth.getAuthorities() == null || auth.getAuthorities().isEmpty()) {
            return "ANONYMOUS";
        }
        return auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.joining(","));
    }

    private String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    private String extractUserAgent(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String ua = request.getHeader("User-Agent");
        return (ua != null && !ua.isBlank()) ? ua : "unknown";
    }

    private String inferExportType(String uri) {
        String lower = uri.toLowerCase();
        if (lower.contains("accounting-csv")) return "accounting_csv";
        if (lower.contains("benchmark-csv")) return "benchmark_csv";
        if (lower.contains("audit/security/export")) return "security_audit_export";
        return "bulk_export";
    }
}
