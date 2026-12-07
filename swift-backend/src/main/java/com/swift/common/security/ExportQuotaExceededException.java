package com.swift.common.security;

/**
 * Thrown when an admin exceeds the configured hourly data export rate quota (HTTP 429).
 */
public class ExportQuotaExceededException extends RuntimeException {

    private final long retryAfterSeconds;

    public ExportQuotaExceededException(String message, long retryAfterSeconds) {
        super(message);
        this.retryAfterSeconds = Math.max(1L, retryAfterSeconds);
    }

    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }
}
