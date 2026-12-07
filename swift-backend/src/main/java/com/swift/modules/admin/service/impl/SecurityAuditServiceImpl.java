package com.swift.modules.admin.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.swift.common.security.CsvFormulaSanitizer;
import com.swift.common.security.SecurityEventType;
import com.swift.modules.admin.dto.LogSecurityEventRequest;
import com.swift.modules.admin.dto.SecurityAnomalyAlertResponse;
import com.swift.modules.admin.dto.SecurityAuditLogResponse;
import com.swift.modules.admin.service.SecurityAuditService;
import com.swift.modules.auth.model.SecurityAuditLog;
import com.swift.modules.auth.repository.SecurityAuditLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class SecurityAuditServiceImpl implements SecurityAuditService {

    private static final Logger log = LoggerFactory.getLogger(SecurityAuditServiceImpl.class);

    private final SecurityAuditLogRepository auditLogRepository;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    public SecurityAuditServiceImpl(
            SecurityAuditLogRepository auditLogRepository,
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper
    ) {
        this.auditLogRepository = auditLogRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional
    public SecurityAuditLogResponse logSecurityEvent(LogSecurityEventRequest request, UUID callerUserId, String callerEmail) {
        String severity = normalizeSeverity(request.severity());
        String effectiveEmail;
        if (request.userEmail() != null && !request.userEmail().isBlank()) {
            effectiveEmail = request.userEmail().trim().toLowerCase(Locale.ROOT);
        } else if (callerEmail != null) {
            effectiveEmail = callerEmail;
        } else {
            effectiveEmail = "admin@swift.ph";
        }

        Map<String, Object> baseMetadata = request.metadata() != null ? request.metadata() : Map.of();
        SecurityEventType resolvedEventType = SecurityEventType.resolveFrom(
                request.eventType(),
                baseMetadata,
                request.action()
        );
        String resolvedTargetResource = SecurityEventType.resolveTargetResource(
                request.targetResource(),
                baseMetadata
        );

        Map<String, Object> rpcMetadata = new LinkedHashMap<>(baseMetadata);
        if (resolvedEventType != SecurityEventType.GENERAL) {
            rpcMetadata.putIfAbsent("event_type", resolvedEventType.name());
        }
        if (resolvedTargetResource != null && !resolvedTargetResource.isBlank()) {
            rpcMetadata.putIfAbsent("target_resource", resolvedTargetResource);
        }

        UUID generatedId = null;

        // Try calling the PostgreSQL stored procedure public.log_security_event
        try {
            String jsonMetadata = objectMapper.writeValueAsString(rpcMetadata);

            generatedId = jdbcTemplate.queryForObject(
                    "SELECT public.log_security_event(?, ?, ?, ?::jsonb)",
                    UUID.class,
                    request.action(),
                    severity,
                    request.terminalIp(),
                    jsonMetadata
            );
        } catch (Exception ex) {
            log.debug("Stored procedure invocation failed or not in Postgres runtime, falling back to repository: {}", ex.getMessage());
        }

        if (generatedId != null) {
            return auditLogRepository.findById(generatedId)
                    .map(this::mapToResponse)
                    .orElseGet(() -> createDirectFallback(
                            request,
                            callerUserId,
                            effectiveEmail,
                            resolvedEventType,
                            resolvedTargetResource,
                            severity
                    ));
        }

        return createDirectFallback(
                request,
                callerUserId,
                effectiveEmail,
                resolvedEventType,
                resolvedTargetResource,
                severity
        );
    }

    private SecurityAuditLogResponse createDirectFallback(
            LogSecurityEventRequest request,
            UUID callerUserId,
            String effectiveEmail,
            SecurityEventType resolvedEventType,
            String resolvedTargetResource,
            String severity
    ) {
        SecurityAuditLog entity = new SecurityAuditLog(
                callerUserId,
                effectiveEmail,
                request.action(),
                resolvedEventType.name(),
                resolvedTargetResource,
                severity,
                request.terminalIp() != null ? request.terminalIp() : "192.168.1.100 (Admin PC)",
                request.metadata() != null ? request.metadata() : Map.of()
        );
        SecurityAuditLog saved = auditLogRepository.save(entity);
        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<SecurityAuditLogResponse> getSecurityAuditLogs(
            String severity,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate,
            int page,
            int size
    ) {
        return getSecurityAuditLogs(severity, null, false, search, startDate, endDate, page, size);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<SecurityAuditLogResponse> getSecurityAuditLogs(
            String severity,
            String eventType,
            boolean anomaliesOnly,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate,
            int page,
            int size
    ) {
        String filterSeverity = (severity == null || severity.isBlank() || "all".equalsIgnoreCase(severity)) ? null : severity.trim();
        String filterSearch = (search == null || search.isBlank()) ? null : search.trim();
        String filterEventType = (eventType == null || eventType.isBlank() || "all".equalsIgnoreCase(eventType))
                ? null
                : SecurityEventType.fromRaw(eventType).name();

        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.max(1, size));

        if (filterEventType == null && !anomaliesOnly && startDate == null && endDate == null) {
            return auditLogRepository.findWithFilters(filterSeverity, filterSearch, pageable)
                    .map(this::mapToResponse);
        }

        List<SecurityAuditLog> candidates = auditLogRepository.findWithFiltersList(filterSeverity, filterSearch);
        List<SecurityAuditLogResponse> filtered = candidates.stream()
                .filter(entry -> startDate == null || (entry.getCreatedAt() != null && !entry.getCreatedAt().isBefore(startDate)))
                .filter(entry -> endDate == null || (entry.getCreatedAt() != null && !entry.getCreatedAt().isAfter(endDate)))
                .map(this::mapToResponse)
                .filter(resp -> filterEventType == null || filterEventType.equalsIgnoreCase(resp.eventType()))
                .filter(resp -> !anomaliesOnly || isHighSeverityAnomaly(resp))
                .toList();

        int start = (int) Math.min(pageable.getOffset(), filtered.size());
        int end = Math.min(start + pageable.getPageSize(), filtered.size());
        return new PageImpl<>(filtered.subList(start, end), pageable, filtered.size());
    }

    @Override
    @Transactional(readOnly = true)
    public List<SecurityAnomalyAlertResponse> getSecurityAnomalies(int repeatThreshold) {
        int threshold = Math.max(1, repeatThreshold);
        List<SecurityAuditLog> allLogs = auditLogRepository.findAllByOrderByCreatedAtDesc();

        Map<SecurityEventType, List<SecurityAuditLogResponse>> grouped = new EnumMap<>(SecurityEventType.class);
        for (SecurityAuditLog entity : allLogs) {
            SecurityAuditLogResponse resp = mapToResponse(entity);
            SecurityEventType type = SecurityEventType.fromRaw(resp.eventType());
            if (!type.isHighSeverityAnomaly()) {
                continue;
            }
            grouped.computeIfAbsent(type, k -> new ArrayList<>()).add(resp);
        }

        List<SecurityAnomalyAlertResponse> alerts = new ArrayList<>();
        for (Map.Entry<SecurityEventType, List<SecurityAuditLogResponse>> entry : grouped.entrySet()) {
            List<SecurityAuditLogResponse> bucket = entry.getValue();
            if (bucket.size() < threshold) {
                continue;
            }
            SecurityEventType type = entry.getKey();
            OffsetDateTime latest = bucket.stream()
                    .map(SecurityAuditLogResponse::timestamp)
                    .filter(Objects::nonNull)
                    .max(OffsetDateTime::compareTo)
                    .orElse(OffsetDateTime.now());
            List<String> actors = bucket.stream()
                    .map(SecurityAuditLogResponse::userEmail)
                    .filter(s -> s != null && !s.isBlank())
                    .distinct()
                    .toList();
            List<String> ips = bucket.stream()
                    .map(SecurityAuditLogResponse::terminalIp)
                    .filter(s -> s != null && !s.isBlank())
                    .distinct()
                    .toList();
            List<String> resources = bucket.stream()
                    .map(SecurityAuditLogResponse::targetResource)
                    .filter(s -> s != null && !s.isBlank())
                    .distinct()
                    .toList();

            String summary = String.format(
                    "%d repeated %s (%s) events detected across %d actor(s)",
                    bucket.size(),
                    type.label(),
                    type.name(),
                    Math.max(1, actors.size())
            );

            alerts.add(new SecurityAnomalyAlertResponse(
                    type.name(),
                    type.label(),
                    bucket.size(),
                    threshold,
                    "security_alert",
                    latest,
                    actors,
                    ips,
                    resources,
                    summary
            ));
        }

        alerts.sort(Comparator.comparingInt(SecurityAnomalyAlertResponse::count).reversed());
        return alerts;
    }

    @Override
    @Transactional(readOnly = true)
    public String exportSecurityAuditLogs(
            String format,
            String severity,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate
    ) {
        return exportSecurityAuditLogsBounded(format, severity, search, startDate, endDate, 10_000).data();
    }

    @Override
    @Transactional(readOnly = true)
    public AuditExportPayload exportSecurityAuditLogsBounded(
            String format,
            String severity,
            String search,
            OffsetDateTime startDate,
            OffsetDateTime endDate,
            int maxRows
    ) {
        String filterSeverity = (severity == null || severity.isBlank() || "all".equalsIgnoreCase(severity)) ? null : severity.trim();
        String filterSearch = (search == null || search.isBlank()) ? null : search.trim();

        List<SecurityAuditLog> logs = auditLogRepository.findWithFiltersList(
                filterSeverity,
                filterSearch
        );
        if (startDate != null) {
            logs = logs.stream().filter(l -> !l.getCreatedAt().isBefore(startDate)).toList();
        }
        if (endDate != null) {
            logs = logs.stream().filter(l -> !l.getCreatedAt().isAfter(endDate)).toList();
        }

        int effectiveMax = Math.max(0, maxRows);
        boolean truncated = logs.size() > effectiveMax;
        List<SecurityAuditLog> boundedLogs = truncated ? logs.subList(0, effectiveMax) : logs;

        if ("json".equalsIgnoreCase(format)) {
            try {
                List<SecurityAuditLogResponse> responses = boundedLogs.stream().map(this::mapToResponse).toList();
                String json = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(responses);
                return new AuditExportPayload(json, boundedLogs.size(), truncated);
            } catch (Exception e) {
                throw new RuntimeException("Failed to serialize audit logs to JSON", e);
            }
        }

        StringBuilder csv = new StringBuilder();
        csv.append("ID,Timestamp,User Email,Action,Severity,Terminal IP,Metadata\n");
        for (SecurityAuditLog logEntry : boundedLogs) {
            csv.append(escapeCsv(logEntry.getId()))
               .append(",")
               .append(escapeCsv(logEntry.getTimestamp()))
               .append(",")
               .append(escapeCsv(logEntry.getUserEmail()))
               .append(",")
               .append(escapeCsv(logEntry.getAction()))
               .append(",")
               .append(escapeCsv(logEntry.getSeverity()))
               .append(",")
               .append(escapeCsv(logEntry.getTerminalIp()))
               .append(",")
               .append(escapeCsv(logEntry.getMetadata()))
               .append("\n");
        }
        return new AuditExportPayload(csv.toString(), boundedLogs.size(), truncated);
    }

    private boolean isHighSeverityAnomaly(SecurityAuditLogResponse resp) {
        SecurityEventType type = SecurityEventType.fromRaw(resp.eventType());
        return type.isHighSeverityAnomaly() || "security_alert".equalsIgnoreCase(resp.severity());
    }

    private String escapeCsv(Object value) {
        if (value == null) return "";
        String str;
        if (value instanceof Map) {
            try {
                str = objectMapper.writeValueAsString(value);
            } catch (Exception ignored) {
                str = value.toString();
            }
        } else {
            str = value.toString();
        }
        return CsvFormulaSanitizer.sanitizeCell(str);
    }

    private String normalizeSeverity(String raw) {
        if (raw == null || raw.isBlank()) return "info";
        String lower = raw.trim().toLowerCase(Locale.ROOT);
        if ("warning".equals(lower) || "security_alert".equals(lower)) {
            return lower;
        }
        return "info";
    }

    public SecurityAuditLogResponse mapToResponse(SecurityAuditLog entity) {
        Map<String, Object> metadata = entity.getMetadata() != null ? entity.getMetadata() : Map.of();
        SecurityEventType resolvedType = SecurityEventType.resolveFrom(
                entity.getEventType(),
                metadata,
                entity.getAction()
        );
        String resolvedTarget = SecurityEventType.resolveTargetResource(
                entity.getTargetResource(),
                metadata
        );

        return new SecurityAuditLogResponse(
                entity.getId(),
                entity.getTimestamp(),
                entity.getUserId(),
                entity.getUserEmail(),
                entity.getAction(),
                resolvedType.name(),
                resolvedTarget,
                entity.getSeverity(),
                entity.getTerminalIp(),
                metadata,
                entity.getEntryHash(),
                entity.getCreatedAt()
        );
    }
}
