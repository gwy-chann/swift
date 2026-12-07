package com.swift.modules.auth.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.swift.common.dto.ErrorDetails;
import com.swift.config.SecurityConfig;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.List;
import java.util.Set;

/**
 * Protects cookie-authenticated state-changing requests (POST/PUT/PATCH/DELETE) against CSRF
 * using defense-in-depth: trusted Origin/Referer verification + constant-time double-submit
 * cookie token validation (XSRF-TOKEN cookie == X-CSRF-Token header).
 *
 * <p>Stateless Authorization Bearer JWT requests bypass CSRF validation (SIAA-141 / [SEC-05]).
 */
@Component
public class CookieCsrfProtectionFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(CookieCsrfProtectionFilter.class);

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");
    private static final Set<String> SESSION_COOKIE_NAMES = Set.of(
            CookieSecurityHelper.SESSION_ROLE_COOKIE,
            CookieSecurityHelper.STAFF_SESSION_COOKIE,
            CookieSecurityHelper.ADMIN_ELEVATED_COOKIE
    );

    private final ObjectMapper objectMapper;
    private final List<String> allowedOrigins;

    public CookieCsrfProtectionFilter(
            ObjectMapper objectMapper,
            @Value("${swift.cors.allowed-origins:}") String allowedOriginsRaw) {
        this.objectMapper = objectMapper;
        this.allowedOrigins = SecurityConfig.parseAllowedOrigins(allowedOriginsRaw);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        String method = request.getMethod();
        if (method == null || SAFE_METHODS.contains(method.toUpperCase())) {
            filterChain.doFilter(request, response);
            return;
        }

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        // Stateless Bearer JWT requests bypass cookie CSRF checks
        if (auth != null && auth.getPrincipal() instanceof SwiftUserPrincipal principal
                && principal.getSource() == SwiftUserPrincipal.AuthSource.SUPABASE_JWT) {
            filterChain.doFilter(request, response);
            return;
        }

        // Only enforce cookie CSRF when the request is authenticated via session cookie
        // or carries SWIFT session cookies without Bearer JWT authentication
        boolean cookieAuthenticated = (auth != null
                && auth.getPrincipal() instanceof SwiftUserPrincipal principal
                && principal.getSource() == SwiftUserPrincipal.AuthSource.SESSION_COOKIE)
                || hasSessionCookie(request);

        if (!cookieAuthenticated) {
            filterChain.doFilter(request, response);
            return;
        }

        // 1. Validate Origin / Referer against configured trusted origins (when present)
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank()) {
            if (!allowedOrigins.contains(origin.trim())) {
                rejectCsrf(request, response, "Untrusted Origin header");
                return;
            }
        } else {
            String referer = request.getHeader("Referer");
            if (referer != null && !referer.isBlank()) {
                String refererOrigin = extractOrigin(referer);
                if (refererOrigin == null || !allowedOrigins.contains(refererOrigin)) {
                    rejectCsrf(request, response, "Untrusted Referer header");
                    return;
                }
            }
        }

        // 2. Validate double-submit CSRF token (XSRF-TOKEN cookie == X-CSRF-Token header)
        String cookieToken = readCookie(request, CookieSecurityHelper.CSRF_TOKEN_COOKIE);
        String headerToken = request.getHeader(CookieSecurityHelper.CSRF_TOKEN_HEADER);

        if (cookieToken == null || cookieToken.isBlank()
                || headerToken == null || headerToken.isBlank()
                || !constantTimeEquals(cookieToken.trim(), headerToken.trim())) {
            rejectCsrf(request, response, "Missing or invalid double-submit CSRF token");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void rejectCsrf(HttpServletRequest request, HttpServletResponse response, String reason) throws IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String principal = auth != null ? auth.getName() : "cookie-session";
        log.warn(
                "[SECURITY_DENIAL] principal={} method={} uri={} remoteAddr={} reason=CSRF_REJECTED({})",
                principal,
                request.getMethod(),
                request.getRequestURI(),
                request.getRemoteAddr(),
                reason
        );

        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ErrorDetails error = new ErrorDetails(
                Instant.now(),
                HttpServletResponse.SC_FORBIDDEN,
                "Forbidden",
                "CSRF validation failed. Missing or invalid CSRF token or untrusted request origin.",
                request.getRequestURI(),
                null
        );
        response.getWriter().write(objectMapper.writeValueAsString(error));
    }

    private static boolean hasSessionCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return false;
        }
        for (Cookie cookie : cookies) {
            if (SESSION_COOKIE_NAMES.contains(cookie.getName())
                    && cookie.getValue() != null
                    && !cookie.getValue().isBlank()) {
                return true;
            }
        }
        return false;
    }

    private static String readCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (name.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8)
        );
    }

    static String extractOrigin(String url) {
        try {
            URI uri = URI.create(url.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) {
                return null;
            }
            int port = uri.getPort();
            return port > 0 ? scheme + "://" + host + ":" + port : scheme + "://" + host;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
