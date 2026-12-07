package com.swift.modules.auth.model;

import com.swift.common.security.SecurityEventType;
import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;

/**
 * Domain entity mapping to Supabase public.security_audit_logs table.
 * Enforces append-only forensic metadata including canonical event_type,
 * target_resource, and tamper-evident SHA-256 hash chain fields (SIAA-145).
 */
@Entity
@Table(name = "security_audit_logs", schema = "public")
public class SecurityAuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "timestamp", nullable = false)
    private OffsetDateTime timestamp = OffsetDateTime.now(ZoneOffset.UTC);

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "user_email", nullable = false)
    private String userEmail;

    @Column(name = "action", nullable = false)
    private String action;

    @Column(name = "event_type")
    private String eventType = SecurityEventType.GENERAL.name();

    @Column(name = "target_resource")
    private String targetResource;

    @Column(name = "severity", nullable = false)
    private String severity; // 'info', 'warning', 'security_alert'

    @Column(name = "terminal_ip")
    private String terminalIp;

    @Convert(converter = JsonMapConverter.class)
    @Column(name = "metadata", columnDefinition = "jsonb")
    private Map<String, Object> metadata;

    @Column(name = "prev_hash")
    private String prevHash;

    @Column(name = "entry_hash")
    private String entryHash;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);

    public SecurityAuditLog() {}

    public SecurityAuditLog(UUID userId, String userEmail, String action, String severity, String terminalIp, Map<String, Object> metadata) {
        this(userId, userEmail, action, null, null, severity, terminalIp, metadata);
    }

    public SecurityAuditLog(
            UUID userId,
            String userEmail,
            String action,
            String eventType,
            String targetResource,
            String severity,
            String terminalIp,
            Map<String, Object> metadata
    ) {
        this.timestamp = OffsetDateTime.now(ZoneOffset.UTC);
        this.userId = userId;
        this.userEmail = userEmail;
        this.action = action;
        this.metadata = metadata != null ? metadata : Map.of();
        this.eventType = SecurityEventType.resolveFrom(eventType, this.metadata, action).name();
        this.targetResource = SecurityEventType.resolveTargetResource(targetResource, this.metadata);
        this.severity = severity;
        this.terminalIp = terminalIp;
        this.createdAt = this.timestamp;
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public OffsetDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(OffsetDateTime timestamp) { this.timestamp = timestamp; }

    public UUID getUserId() { return userId; }
    public void setUserId(UUID userId) { this.userId = userId; }

    public String getUserEmail() { return userEmail; }
    public void setUserEmail(String userEmail) { this.userEmail = userEmail; }

    public String getAction() { return action; }
    public void setAction(String action) { this.action = action; }

    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }

    public String getTargetResource() { return targetResource; }
    public void setTargetResource(String targetResource) { this.targetResource = targetResource; }

    public String getSeverity() { return severity; }
    public void setSeverity(String severity) { this.severity = severity; }

    public String getTerminalIp() { return terminalIp; }
    public void setTerminalIp(String terminalIp) { this.terminalIp = terminalIp; }

    public Map<String, Object> getMetadata() { return metadata; }
    public void setMetadata(Map<String, Object> metadata) { this.metadata = metadata; }

    public String getPrevHash() { return prevHash; }
    public void setPrevHash(String prevHash) { this.prevHash = prevHash; }

    public String getEntryHash() { return entryHash; }
    public void setEntryHash(String entryHash) { this.entryHash = entryHash; }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
