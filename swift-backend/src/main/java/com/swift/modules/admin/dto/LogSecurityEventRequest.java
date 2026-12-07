package com.swift.modules.admin.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.Map;

public record LogSecurityEventRequest(
    @NotBlank(message = "Action is required")
    String action,

    String severity,

    String terminalIp,

    Map<String, Object> metadata,

    String userEmail,

    String eventType,

    String targetResource
) {
    public LogSecurityEventRequest {
        if (severity == null || severity.isBlank()) {
            severity = "info";
        }
        if (metadata == null) {
            metadata = Map.of();
        }
    }

    public LogSecurityEventRequest(
            String action,
            String severity,
            String terminalIp,
            Map<String, Object> metadata,
            String userEmail
    ) {
        this(action, severity, terminalIp, metadata, userEmail, null, null);
    }
}
