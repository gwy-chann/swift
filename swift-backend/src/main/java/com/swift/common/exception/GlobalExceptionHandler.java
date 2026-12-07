package com.swift.common.exception;

import com.swift.common.dto.ErrorDetails;
import com.swift.common.security.ExportQuotaExceededException;
import com.swift.common.security.ExportValidationException;
import com.swift.modules.admin.exception.DuplicateEmailException;
import com.swift.modules.admin.exception.SelfLockoutException;
import com.swift.modules.admin.exception.UserNotFoundException;
import com.swift.modules.auth.exception.RateLimitExceededException;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.time.Instant;
import java.util.List;

/**
 * Centralized exception translator producing standardized ErrorDetails envelopes.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ErrorDetails> handleNotFound(ResourceNotFoundException ex, HttpServletRequest request) {
        log.warn("Resource not found: {}", ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.NOT_FOUND.value(),
            HttpStatus.NOT_FOUND.getReasonPhrase(),
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error);
    }

    @ExceptionHandler(UserNotFoundException.class)
    public ResponseEntity<ErrorDetails> handleUserNotFound(UserNotFoundException ex, HttpServletRequest request) {
        log.warn("User not found: {}", ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.NOT_FOUND.value(),
            HttpStatus.NOT_FOUND.getReasonPhrase(),
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error);
    }

    @ExceptionHandler(SelfLockoutException.class)
    public ResponseEntity<ErrorDetails> handleSelfLockout(SelfLockoutException ex, HttpServletRequest request) {
        log.warn("Self lockout prevented: {}", ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.BAD_REQUEST.value(),
            "SELF_LOCKOUT_PREVENTED",
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error);
    }

    @ExceptionHandler(DuplicateEmailException.class)
    public ResponseEntity<ErrorDetails> handleDuplicateEmail(DuplicateEmailException ex, HttpServletRequest request) {
        log.warn("Duplicate email conflict: {}", ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.CONFLICT.value(),
            "DUPLICATE_EMAIL",
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(com.swift.modules.shift.exception.ActiveShiftConflictException.class)
    public ResponseEntity<ErrorDetails> handleActiveShiftConflict(com.swift.modules.shift.exception.ActiveShiftConflictException ex, HttpServletRequest request) {
        log.warn("Active shift conflict: {}", ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.CONFLICT.value(),
            "ACTIVE_SHIFT_EXISTS",
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(com.swift.modules.shift.exception.ShiftNotFoundException.class)
    public ResponseEntity<ErrorDetails> handleShiftNotFound(com.swift.modules.shift.exception.ShiftNotFoundException ex, HttpServletRequest request) {
        log.warn("Shift not found: {}", ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.NOT_FOUND.value(),
            "SHIFT_NOT_FOUND",
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error);
    }

    @ExceptionHandler(com.swift.modules.shift.exception.ShiftNotActiveException.class)
    public ResponseEntity<ErrorDetails> handleShiftNotActive(com.swift.modules.shift.exception.ShiftNotActiveException ex, HttpServletRequest request) {
        log.warn("Shift not active: {}", ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.BAD_REQUEST.value(),
            "SHIFT_NOT_ACTIVE",
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorDetails> handleValidation(MethodArgumentNotValidException ex, HttpServletRequest request) {
        List<String> errors = ex.getBindingResult().getFieldErrors().stream()
            .map(FieldError::getDefaultMessage)
            .toList();

        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.BAD_REQUEST.value(),
            HttpStatus.BAD_REQUEST.getReasonPhrase(),
            "Validation failed for argument",
            request.getRequestURI(),
            errors
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error);
    }

    @ExceptionHandler(ExportQuotaExceededException.class)
    public ResponseEntity<ErrorDetails> handleExportQuotaExceeded(ExportQuotaExceededException ex, HttpServletRequest request) {
        log.warn("Export rate quota exceeded at {}: {}", request.getRequestURI(), ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.TOO_MANY_REQUESTS.value(),
            "EXPORT_QUOTA_EXCEEDED",
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
            .header("Retry-After", String.valueOf(ex.getRetryAfterSeconds()))
            .body(error);
    }

    @ExceptionHandler(ExportValidationException.class)
    public ResponseEntity<ErrorDetails> handleExportValidation(ExportValidationException ex, HttpServletRequest request) {
        log.warn("Export governance validation failed at {}: {}", request.getRequestURI(), ex.getMessage());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.BAD_REQUEST.value(),
            ex.getErrorCode(),
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public void handleAccessDenied(AccessDeniedException ex) {
        throw ex;
    }

    @ExceptionHandler(AuthenticationException.class)
    public void handleAuthenticationException(AuthenticationException ex) {
        throw ex;
    }

    @ExceptionHandler(RateLimitExceededException.class)
    public ResponseEntity<ErrorDetails> handleRateLimitExceeded(RateLimitExceededException ex, HttpServletRequest request) {
        log.warn("[RATE_LIMIT_EXCEEDED] endpoint={} uri={} retryAfterSeconds={}",
            ex.getEndpoint(), request.getRequestURI(), ex.getRetryAfterSeconds());
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.TOO_MANY_REQUESTS.value(),
            HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
            .header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.getRetryAfterSeconds()))
            .body(error);
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorDetails> handleMethodNotSupported(
            HttpRequestMethodNotSupportedException ex,
            HttpServletRequest request
    ) {
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.METHOD_NOT_ALLOWED.value(),
            HttpStatus.METHOD_NOT_ALLOWED.getReasonPhrase(),
            ex.getMessage(),
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).body(error);
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorDetails> handleNoResourceFound(NoResourceFoundException ex, HttpServletRequest request) {
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.NOT_FOUND.value(),
            HttpStatus.NOT_FOUND.getReasonPhrase(),
            "Resource not found",
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorDetails> handleGeneric(Exception ex, HttpServletRequest request) {
        log.error("Unhandled server exception at {}", request.getRequestURI(), ex);
        ErrorDetails error = new ErrorDetails(
            Instant.now(),
            HttpStatus.INTERNAL_SERVER_ERROR.value(),
            HttpStatus.INTERNAL_SERVER_ERROR.getReasonPhrase(),
            "An unexpected internal error occurred",
            request.getRequestURI(),
            null
        );
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error);
    }
}
