package com.swift.config;

import java.util.Collections;
import java.util.List;

/**
 * Thrown during Spring Boot startup when required production secrets are missing,
 * below minimum length/entropy, or match a banned default value.
 *
 * <p>Invariant: Violation messages MUST NEVER include raw or partial secret values.
 */
public class SecretValidationException extends IllegalStateException {

    private final List<String> violations;

    public SecretValidationException(List<String> violations) {
        super(buildMessage(violations));
        this.violations = Collections.unmodifiableList(List.copyOf(violations));
    }

    public List<String> getViolations() {
        return violations;
    }

    private static String buildMessage(List<String> violations) {
        StringBuilder sb = new StringBuilder(
                "SWIFT Fail-Fast Secret Validation failed. Application startup aborted due to insecure or missing configuration:"
        );
        for (String violation : violations) {
            sb.append(System.lineSeparator()).append("  - ").append(violation);
        }
        return sb.toString();
    }
}
