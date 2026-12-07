package com.swift.config;

import org.springframework.core.env.Environment;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Stateless policy engine enforcing fail-fast secret hygiene across non-local Spring profiles.
 *
 * <p>Security Invariant: Raw secret values are NEVER echoed in violation messages or exceptions.
 */
public final class SecretPolicyValidator {

    public static final int MIN_PASSWORD_LENGTH = 12;
    public static final int MIN_PIN_LENGTH = 6;
    public static final int MIN_PASSWORD_CHAR_CLASSES = 2;

    private static final Set<String> RELAXED_PROFILES = Set.of("local", "test");

    private static final Set<String> BANNED_DEFAULTS = Set.of(
            "postgres",
            "password",
            "admin",
            "admin123",
            "root",
            "secret",
            "changeme",
            "default",
            "8888",
            "1234",
            "0000",
            "1111",
            "9999",
            "mock-service-key",
            "mock-anon-key"
    );

    private SecretPolicyValidator() {
    }

    /**
     * Returns true ONLY when active profiles are non-empty and every active profile is
     * strictly 'local' or 'test'. Empty (default) profiles or any profile containing
     * 'prod'/'staging' are fail-closed (returns false).
     */
    public static boolean isRelaxedProfile(Environment environment) {
        String[] activeProfiles = environment.getActiveProfiles();
        if (activeProfiles == null || activeProfiles.length == 0) {
            return false;
        }
        for (String profile : activeProfiles) {
            if (profile == null || !RELAXED_PROFILES.contains(profile.trim().toLowerCase(Locale.ROOT))) {
                return false;
            }
        }
        return true;
    }

    public static boolean isBannedDefault(String candidate) {
        if (candidate == null) {
            return false;
        }
        return BANNED_DEFAULTS.contains(candidate.trim().toLowerCase(Locale.ROOT));
    }

    /**
     * Validates all required secrets in non-local/non-test profiles.
     * Throws {@link SecretValidationException} immediately if any violation is detected.
     */
    public static void validate(Environment environment) {
        if (isRelaxedProfile(environment)) {
            return;
        }

        List<String> violations = new ArrayList<>();

        String resolvedDatabaseUrl = resolveProperty(environment, "spring.datasource.url", "DATABASE_URL");
        String resolvedDatabaseUser = resolveProperty(environment, "spring.datasource.username", "DATABASE_USER");

        validateRequiredNonBlank(
                violations,
                "DATABASE_URL",
                "spring.datasource.url",
                resolvedDatabaseUrl
        );

        validateRequiredNonBlank(
                violations,
                "DATABASE_USER",
                "spring.datasource.username",
                resolvedDatabaseUser
        );

        DatabaseSecurityPolicyValidator.validate(violations, resolvedDatabaseUrl, resolvedDatabaseUser);

        validateStrongPassword(
                violations,
                "DATABASE_PASSWORD",
                "spring.datasource.password",
                resolveProperty(environment, "spring.datasource.password", "DATABASE_PASSWORD")
        );

        validateStrongPassword(
                violations,
                "ADMIN_ELEVATION_PASSWORD",
                "swift.auth.admin-elevation-password",
                resolveProperty(environment, "swift.auth.admin-elevation-password", "ADMIN_ELEVATION_PASSWORD")
        );

        validateStrongPin(
                violations,
                "ADMIN_ELEVATION_PIN",
                "swift.auth.admin-elevation-pin",
                resolveProperty(environment, "swift.auth.admin-elevation-pin", "ADMIN_ELEVATION_PIN")
        );

        if (!violations.isEmpty()) {
            throw new SecretValidationException(violations);
        }
    }

    private static String resolveProperty(Environment env, String springKey, String envKey) {
        String value = env.getProperty(springKey);
        if (value == null || value.isBlank()) {
            value = env.getProperty(envKey);
        }
        return value;
    }

    private static void validateRequiredNonBlank(
            List<String> violations,
            String envVar,
            String springProperty,
            String value
    ) {
        if (value == null || value.isBlank()) {
            violations.add(envVar + " (" + springProperty + "): missing or blank in non-local profile");
        }
    }

    private static void validateStrongPassword(
            List<String> violations,
            String envVar,
            String springProperty,
            String value
    ) {
        if (value == null || value.isBlank()) {
            violations.add(envVar + " (" + springProperty + "): missing or blank in non-local profile");
            return;
        }

        String trimmed = value.trim();
        if (isBannedDefault(trimmed)) {
            violations.add(envVar + " (" + springProperty + "): matches a banned weak default secret");
            return;
        }

        if (trimmed.length() < MIN_PASSWORD_LENGTH) {
            violations.add(envVar + " (" + springProperty + "): must be at least " + MIN_PASSWORD_LENGTH + " characters long");
        }

        if (countCharacterClasses(trimmed) < MIN_PASSWORD_CHAR_CLASSES) {
            violations.add(envVar + " (" + springProperty + "): insufficient entropy (must include at least " + MIN_PASSWORD_CHAR_CLASSES + " character classes: uppercase, lowercase, digits, or symbols)");
        }
    }

    private static void validateStrongPin(
            List<String> violations,
            String envVar,
            String springProperty,
            String value
    ) {
        if (value == null || value.isBlank()) {
            violations.add(envVar + " (" + springProperty + "): missing or blank in non-local profile");
            return;
        }

        String trimmed = value.trim();
        if (isBannedDefault(trimmed)) {
            violations.add(envVar + " (" + springProperty + "): matches a banned weak default secret");
            return;
        }

        if (trimmed.length() < MIN_PIN_LENGTH) {
            violations.add(envVar + " (" + springProperty + "): must be at least " + MIN_PIN_LENGTH + " characters long");
        }

        long distinctChars = trimmed.chars().distinct().count();
        if (distinctChars < 2) {
            violations.add(envVar + " (" + springProperty + "): insufficient entropy (cannot consist of a single repeated character)");
        }
    }

    private static int countCharacterClasses(String value) {
        boolean hasLower = false;
        boolean hasUpper = false;
        boolean hasDigit = false;
        boolean hasSymbol = false;

        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (Character.isLowerCase(c)) {
                hasLower = true;
            } else if (Character.isUpperCase(c)) {
                hasUpper = true;
            } else if (Character.isDigit(c)) {
                hasDigit = true;
            } else {
                hasSymbol = true;
            }
        }

        int classes = 0;
        if (hasLower) classes++;
        if (hasUpper) classes++;
        if (hasDigit) classes++;
        if (hasSymbol) classes++;
        return classes;
    }
}
