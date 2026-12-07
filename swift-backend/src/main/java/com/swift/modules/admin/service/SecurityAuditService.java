package com.swift.modules.admin.service;

import com.swift.modules.admin.dto.LogSecurityEventRequest;
import com.swift.modules.admin.dto.SecurityAnomalyAlertResponse;
import com.swift.modules.admin.dto.SecurityAuditLogResponse;
import org.springframework.data.domain.Page;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public interface SecurityAuditService {

    SecurityAuditLogResponse logSecurityEvent(LogSecurityEventRequest request, UUID callerUserId, String callerEmail);

    Page<SecurityAuditLogResponse> getSecurityAuditLogs(
            String severity,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate,
            int page,
            int size
    );

    Page<SecurityAuditLogResponse> getSecurityAuditLogs(
            String severity,
            String eventType,
            boolean anomaliesOnly,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate,
            int page,
            int size
    );

    List<SecurityAnomalyAlertResponse> getSecurityAnomalies(int repeatThreshold);

    record AuditExportPayload(String data, int rowCount, boolean truncated) {}

    String exportSecurityAuditLogs(
            String format,
            String severity,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate
    );

    AuditExportPayload exportSecurityAuditLogsBounded(
            String format,
            String severity,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate,
            int maxRows
    );
}
