package com.swift.common.security;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Canonical Security Audit Event Taxonomy (SIAA-145 / [SEC-09]).
 * Mirrors TypeScript `lib/security/audit-taxonomy.ts` across Next.js and Spring Boot.
 */
public enum SecurityEventType {
    AUTH_FAILURE("Auth Failure", "warning", false),
    BRUTE_FORCE_LOCKOUT("Brute-Force Lockout", "security_alert", true),
    RBAC_DENIED("RBAC Denied", "security_alert", true),
    ADMIN_ELEVATION("Admin Elevation", "warning", false),
    ROLE_CHANGED("Role Changed", "warning", false),
    DATA_EXPORT_COMPLETED("Export Completed", "info", false),
    DATA_EXPORT_DENIED("Export Denied", "security_alert", true),
    GENERAL("Operational Event", "info", false);

    private final String label;
    private final String defaultSeverity;
    private final boolean highSeverityAnomaly;

    SecurityEventType(String label, String defaultSeverity, boolean highSeverityAnomaly) {
        this.label = label;
        this.defaultSeverity = defaultSeverity;
        this.highSeverityAnomaly = highSeverityAnomaly;
    }

    public String label() {
        return label;
    }

    public String defaultSeverity() {
        return defaultSeverity;
    }

    public boolean isHighSeverityAnomaly() {
        return highSeverityAnomaly;
    }

    public static SecurityEventType fromRaw(String raw) {
        if (raw == null || raw.isBlank()) {
            return GENERAL;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        for (SecurityEventType type : values()) {
            if (type.name().equals(upper)) {
                return type;
            }
        }
        if ("EXPORT_DENIED".equals(upper) || upper.contains("DATA_EXPORT_DENIED") || upper.contains("EXPORT_DENIED")) {
            return DATA_EXPORT_DENIED;
        }
        if (upper.contains("DATA_EXPORT_COMPLETED")) {
            return DATA_EXPORT_COMPLETED;
        }
        if (upper.contains("BRUTE_FORCE_LOCKOUT") || upper.contains("LOCKOUT")) {
            return BRUTE_FORCE_LOCKOUT;
        }
        if (upper.contains("RBAC_DENIED") || upper.contains("ACCESS DENIED") || upper.contains("FORBIDDEN")) {
            return RBAC_DENIED;
        }
        if (upper.contains("ADMIN_ELEVATION") || upper.contains("ELEVATION")) {
            return ADMIN_ELEVATION;
        }
        if (upper.contains("ROLE_CHANGED") || upper.contains("ROLE CHANGE") || upper.contains("PERMISSION")) {
            return ROLE_CHANGED;
        }
        if (upper.contains("AUTH_FAILURE") || upper.contains("LOGIN FAIL") || upper.contains("INVALID CREDENTIAL")) {
            return AUTH_FAILURE;
        }
        return GENERAL;
    }

    public static SecurityEventType resolveFrom(
            String explicitEventType,
            Map<String, Object> metadata,
            String action
    ) {
        if (explicitEventType != null && !explicitEventType.isBlank()) {
            SecurityEventType explicit = fromRaw(explicitEventType);
            if (explicit != GENERAL) {
                return explicit;
            }
        }
        if (metadata != null) {
            Object metaVal = metadata.get("event_type");
            if (metaVal == null) {
                metaVal = metadata.get("eventType");
            }
            if (metaVal instanceof String s && !s.isBlank()) {
                SecurityEventType fromMeta = fromRaw(s);
                if (fromMeta != GENERAL) {
                    return fromMeta;
                }
            }
        }
        return fromRaw(action);
    }

    public static String resolveTargetResource(String explicitTarget, Map<String, Object> metadata) {
        if (explicitTarget != null && !explicitTarget.isBlank()) {
            return explicitTarget.trim();
        }
        if (metadata == null || metadata.isEmpty()) {
            return null;
        }
        List<String> keys = List.of(
                "target_resource",
                "targetResource",
                "uri",
                "endpoint",
                "export_type",
                "resource",
                "targetUserEmail",
                "sku",
                "invoice",
                "terminal"
        );
        for (String key : keys) {
            Object value = metadata.get(key);
            if (value instanceof String s && !s.isBlank()) {
                return s.trim();
            }
        }
        return null;
    }
}
