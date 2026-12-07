package com.swift.modules.auth.security;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;

/**
 * Centralized cookie builder enforcing HttpOnly, Secure (in prod), and SameSite=Lax/Strict
 * across all SWIFT authentication, kiosk session, and double-submit CSRF cookies (SIAA-141).
 */
@Component
public class CookieSecurityHelper {

    public static final String SESSION_ROLE_COOKIE = "swift-session-role";
    public static final String STAFF_SESSION_COOKIE = "swift-staff-session";
    public static final String USER_NAME_COOKIE = "swift-user-name";
    public static final String ADMIN_ELEVATED_COOKIE = "swift_admin_elevated";
    public static final String CSRF_TOKEN_COOKIE = "XSRF-TOKEN";
    public static final String CSRF_TOKEN_HEADER = "X-CSRF-Token";

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int CSRF_TOKEN_BYTES = 32;

    private final boolean cookieSecure;
    private final String defaultSameSite;

    public CookieSecurityHelper(
            @Value("${swift.auth.cookie-secure:false}") boolean cookieSecure,
            @Value("${swift.auth.cookie-same-site:Lax}") String defaultSameSite) {
        this.cookieSecure = cookieSecure;
        this.defaultSameSite = (defaultSameSite == null || defaultSameSite.isBlank()) ? "Lax" : defaultSameSite.trim();
    }

    public boolean isCookieSecure() {
        return cookieSecure;
    }

    public String getDefaultSameSite() {
        return defaultSameSite;
    }

    public void addHttpOnlySessionCookie(HttpServletResponse response, String name, String value, long maxAgeSeconds) {
        addCookie(response, name, value, maxAgeSeconds, true, defaultSameSite);
    }

    public void addStrictHttpOnlyCookie(HttpServletResponse response, String name, String value, long maxAgeSeconds) {
        addCookie(response, name, value, maxAgeSeconds, true, "Strict");
    }

    public void addReadableCookie(HttpServletResponse response, String name, String value, long maxAgeSeconds) {
        addCookie(response, name, value, maxAgeSeconds, false, defaultSameSite);
    }

    /**
     * Generates a cryptographically strong 256-bit CSRF token and emits it in the XSRF-TOKEN cookie
     * (HttpOnly=false so same-origin browser clients can echo it in X-CSRF-Token).
     */
    public String issueCsrfTokenCookie(HttpServletResponse response, long maxAgeSeconds) {
        String token = generateCsrfToken();
        addCookie(response, CSRF_TOKEN_COOKIE, token, maxAgeSeconds, false, defaultSameSite);
        return token;
    }

    public void clearAllAuthCookies(HttpServletResponse response) {
        clearCookie(response, SESSION_ROLE_COOKIE, true, defaultSameSite);
        clearCookie(response, USER_NAME_COOKIE, false, defaultSameSite);
        clearCookie(response, STAFF_SESSION_COOKIE, true, defaultSameSite);
        clearCookie(response, ADMIN_ELEVATED_COOKIE, true, "Strict");
        clearCookie(response, CSRF_TOKEN_COOKIE, false, defaultSameSite);
    }

    private void addCookie(HttpServletResponse response,
                           String name,
                           String value,
                           long maxAgeSeconds,
                           boolean httpOnly,
                           String sameSite) {
        String safeValue = value != null ? value.replace("\r", "").replace("\n", "").replace(";", "") : "";
        long clampedMaxAge = Math.max(0L, maxAgeSeconds);
        if (containsNonTokenChars(safeValue)) {
            StringBuilder header = new StringBuilder();
            header.append(name).append('=').append(safeValue)
                    .append("; Path=/")
                    .append("; Max-Age=").append(clampedMaxAge);
            if (cookieSecure) {
                header.append("; Secure");
            }
            if (httpOnly) {
                header.append("; HttpOnly");
            }
            if (sameSite != null && !sameSite.isBlank()) {
                header.append("; SameSite=").append(sameSite);
            }
            response.addHeader(HttpHeaders.SET_COOKIE, header.toString());
            return;
        }
        ResponseCookie cookie = ResponseCookie.from(name, safeValue)
                .path("/")
                .httpOnly(httpOnly)
                .secure(cookieSecure)
                .sameSite(sameSite)
                .maxAge(Duration.ofSeconds(clampedMaxAge))
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private static boolean containsNonTokenChars(String value) {
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c <= 0x20 || c >= 0x7F || c == '"' || c == ',' || c == ';' || c == '\\') {
                return true;
            }
        }
        return false;
    }

    private void clearCookie(HttpServletResponse response, String name, boolean httpOnly, String sameSite) {
        ResponseCookie cookie = ResponseCookie.from(name, "")
                .path("/")
                .httpOnly(httpOnly)
                .secure(cookieSecure)
                .sameSite(sameSite)
                .maxAge(Duration.ZERO)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    public static String generateCsrfToken() {
        byte[] bytes = new byte[CSRF_TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
