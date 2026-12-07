package com.swift.modules.auth.exception;

/**
 * Thrown when an IP address or staff account exceeds the allowed failed authentication
 * attempts within the sliding window (SIAA-141 / [SEC-05]).
 */
public class RateLimitExceededException extends RuntimeException {

    private final long retryAfterSeconds;
    private final String endpoint;

    public RateLimitExceededException(long retryAfterSeconds, String endpoint, String message) {
        super(message);
        this.retryAfterSeconds = Math.max(1L, retryAfterSeconds);
        this.endpoint = endpoint;
    }

    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }

    public String getEndpoint() {
        return endpoint;
    }
}
