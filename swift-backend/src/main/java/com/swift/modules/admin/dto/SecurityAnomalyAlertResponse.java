package com.swift.modules.admin.dto;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * Aggregated high-severity security anomaly alert returned by
 * GET /api/v1/admin/audit/security/anomalies (SIAA-145 / [SEC-09]).
 */
public record SecurityAnomalyAlertResponse(
        String eventType,
        String label,
        int count,
        int threshold,
        String severity,
        OffsetDateTime latestTimestamp,
        List<String> actors,
        List<String> terminalIps,
        List<String> targetResources,
        String summary
) {}
