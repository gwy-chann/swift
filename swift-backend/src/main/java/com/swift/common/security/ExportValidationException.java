package com.swift.common.security;

/**
 * Thrown when a data export request violates date-range or row-ceiling governance bounds (HTTP 400).
 */
public class ExportValidationException extends RuntimeException {

    private final String errorCode;

    public ExportValidationException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
