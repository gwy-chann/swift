package com.swift.config;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Stateless policy validator enforcing SIAA-138 ([SEC-02]):
 *   1. Non-superuser PostgreSQL application role (rejects postgres, supabase_admin, root, etc.)
 *   2. Mandatory TLS encryption (sslmode=require, verify-ca, or verify-full) on JDBC/PostgreSQL URLs
 *
 * <p>Security Invariant: Raw database URLs and credentials are NEVER echoed in violation messages.
 */
public final class DatabaseSecurityPolicyValidator {

    public static final Set<String> BANNED_SUPERUSER_ROLES = Set.of(
            "postgres",
            "supabase_admin",
            "supabase_auth_admin",
            "supabase_storage_admin",
            "rdsadmin",
            "root"
    );

    public static final Set<String> ALLOWED_PRODUCTION_SSL_MODES = Set.of(
            "require",
            "verify-ca",
            "verify-full"
    );

    private DatabaseSecurityPolicyValidator() {
    }

    public static boolean isBannedSuperuserRole(String username) {
        if (username == null || username.isBlank()) {
            return false;
        }
        return BANNED_SUPERUSER_ROLES.contains(username.trim().toLowerCase(Locale.ROOT));
    }

    public static boolean isAllowedProductionSslMode(String sslMode) {
        if (sslMode == null || sslMode.isBlank()) {
            return false;
        }
        return ALLOWED_PRODUCTION_SSL_MODES.contains(sslMode.trim().toLowerCase(Locale.ROOT));
    }

    /**
     * Validates that DATABASE_USER is not a privileged/superuser role and that DATABASE_URL
     * enforces mandatory TLS in non-local/non-test profiles.
     */
    public static void validate(List<String> violations, String databaseUrl, String databaseUser) {
        if (databaseUser != null && !databaseUser.isBlank() && isBannedSuperuserRole(databaseUser)) {
            violations.add(
                    "DATABASE_USER (spring.datasource.username): superuser/admin database role is forbidden in non-local profiles; use dedicated least-privilege role 'swift_app'"
            );
        }

        if (databaseUrl != null && !databaseUrl.isBlank()) {
            String embeddedUser = extractEmbeddedUser(databaseUrl);
            if (embeddedUser != null && isBannedSuperuserRole(embeddedUser)) {
                violations.add(
                        "DATABASE_URL (spring.datasource.url): embedded superuser/admin database role is forbidden in non-local profiles; use dedicated least-privilege role 'swift_app'"
                );
            }

            String sslMode = extractQueryParam(databaseUrl, "sslmode");
            if (sslMode == null || sslMode.isBlank()) {
                violations.add(
                        "DATABASE_URL (spring.datasource.url): mandatory TLS required in non-local profiles (set sslmode=require, verify-ca, or verify-full)"
                );
            } else if (!isAllowedProductionSslMode(sslMode)) {
                violations.add(
                        "DATABASE_URL (spring.datasource.url): insecure sslmode rejected in non-local profiles (must be require, verify-ca, or verify-full)"
                );
            }
        }
    }

    static String extractQueryParam(String rawUrl, String targetKey) {
        int queryIdx = rawUrl.indexOf('?');
        if (queryIdx < 0 || queryIdx == rawUrl.length() - 1) {
            return null;
        }
        String query = rawUrl.substring(queryIdx + 1);
        int fragmentIdx = query.indexOf('#');
        if (fragmentIdx >= 0) {
            query = query.substring(0, fragmentIdx);
        }
        for (String pair : query.split("&")) {
            int eqIdx = pair.indexOf('=');
            String key = eqIdx >= 0 ? pair.substring(0, eqIdx) : pair;
            String decodedKey = URLDecoder.decode(key, StandardCharsets.UTF_8).trim();
            if (decodedKey.equalsIgnoreCase(targetKey)) {
                String value = eqIdx >= 0 ? pair.substring(eqIdx + 1) : "";
                return URLDecoder.decode(value, StandardCharsets.UTF_8).trim();
            }
        }
        return null;
    }

    static String extractEmbeddedUser(String rawUrl) {
        String normalized = rawUrl.trim();
        if (normalized.regionMatches(true, 0, "jdbc:", 0, 5)) {
            normalized = normalized.substring(5);
        }
        try {
            URI uri = URI.create(normalized);
            String userInfo = uri.getUserInfo();
            if (userInfo != null && !userInfo.isBlank()) {
                int colonIdx = userInfo.indexOf(':');
                String user = colonIdx >= 0 ? userInfo.substring(0, colonIdx) : userInfo;
                return user.trim();
            }
        } catch (IllegalArgumentException ignored) {
            // Fall back to checking query parameter 'user'
        }
        return extractQueryParam(rawUrl, "user");
    }
}
