package com.swift.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.swift.common.dto.ErrorDetails;
import com.swift.common.security.ExportGovernanceService;
import com.swift.common.security.SecurityEventType;
import com.swift.modules.admin.dto.LogSecurityEventRequest;
import com.swift.modules.admin.service.SecurityAuditService;
import com.swift.modules.auth.security.CookieAuthenticationFilter;
import com.swift.modules.auth.security.CookieCsrfProtectionFilter;
import com.swift.modules.auth.security.SupabaseJwtAuthFilter;
import com.swift.modules.auth.security.SwiftUserPrincipal;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
public class SecurityConfig {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfig.class);

    private static final List<String> EXPLICIT_ALLOWED_HEADERS = List.of(
        "Authorization",
        "Content-Type",
        "Accept",
        "Origin",
        "X-Requested-With",
        "X-CSRF-Token",
        "X-Request-Id"
    );

    private final SupabaseJwtAuthFilter jwtAuthFilter;
    private final CookieAuthenticationFilter cookieAuthFilter;
    private final CookieCsrfProtectionFilter cookieCsrfProtectionFilter;
    private final ObjectMapper objectMapper;
    private final ObjectProvider<ExportGovernanceService> exportGovernanceServiceProvider;
    private final ObjectProvider<SecurityAuditService> securityAuditServiceProvider;
    private final String allowedOriginsRaw;
    private final boolean apiDocsEnabled;
    private final boolean swaggerUiEnabled;

    public SecurityConfig(
            SupabaseJwtAuthFilter jwtAuthFilter,
            CookieAuthenticationFilter cookieAuthFilter,
            CookieCsrfProtectionFilter cookieCsrfProtectionFilter,
            ObjectMapper objectMapper,
            ObjectProvider<ExportGovernanceService> exportGovernanceServiceProvider,
            ObjectProvider<SecurityAuditService> securityAuditServiceProvider,
            @Value("${swift.cors.allowed-origins:}") String allowedOriginsRaw,
            @Value("${springdoc.api-docs.enabled:true}") boolean apiDocsEnabled,
            @Value("${springdoc.swagger-ui.enabled:true}") boolean swaggerUiEnabled) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.cookieAuthFilter = cookieAuthFilter;
        this.cookieCsrfProtectionFilter = cookieCsrfProtectionFilter;
        this.objectMapper = objectMapper;
        this.exportGovernanceServiceProvider = exportGovernanceServiceProvider;
        this.securityAuditServiceProvider = securityAuditServiceProvider;
        this.allowedOriginsRaw = allowedOriginsRaw;
        this.apiDocsEnabled = apiDocsEnabled;
        this.swaggerUiEnabled = swaggerUiEnabled;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        boolean docsDisabled = !apiDocsEnabled && !swaggerUiEnabled;

        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, authException) -> {
                    ExportGovernanceService governance = exportGovernanceServiceProvider.getIfAvailable();
                    if (governance != null && governance.isExportUri(request.getRequestURI())) {
                        governance.recordHttpExportDenied(request, null, HttpServletResponse.SC_UNAUTHORIZED, "UNAUTHENTICATED");
                    }

                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    ErrorDetails error = new ErrorDetails(
                        Instant.now(),
                        HttpServletResponse.SC_UNAUTHORIZED,
                        "Unauthorized",
                        "Full authentication is required to access this resource",
                        request.getRequestURI(),
                        null
                    );
                    response.getWriter().write(objectMapper.writeValueAsString(error));
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    Authentication auth = SecurityContextHolder.getContext().getAuthentication();
                    String principal = auth != null ? auth.getName() : "anonymous";
                    String roles = auth != null
                        ? auth.getAuthorities().stream()
                            .map(Object::toString)
                            .collect(Collectors.joining(","))
                        : "NONE";
                    log.warn(
                        "[SECURITY_DENIAL] principal={} roles={} method={} uri={} remoteAddr={} reason={}",
                        principal,
                        roles,
                        request.getMethod(),
                        request.getRequestURI(),
                        request.getRemoteAddr(),
                        accessDeniedException.getMessage()
                    );

                    ExportGovernanceService governance = exportGovernanceServiceProvider.getIfAvailable();
                    if (governance != null && governance.isExportUri(request.getRequestURI())) {
                        governance.recordHttpExportDenied(request, auth, HttpServletResponse.SC_FORBIDDEN, "INSUFFICIENT_ROLE");
                    } else {
                        SecurityAuditService auditService = securityAuditServiceProvider.getIfAvailable();
                        if (auditService != null) {
                            try {
                                java.util.UUID actorId = (auth != null && auth.getPrincipal() instanceof SwiftUserPrincipal p)
                                        ? p.getId()
                                        : null;
                                String actorEmail = (auth != null && auth.getPrincipal() instanceof SwiftUserPrincipal p)
                                        ? p.getEmail()
                                        : principal;
                                java.util.Map<String, Object> meta = new java.util.LinkedHashMap<>();
                                meta.put("event_type", SecurityEventType.RBAC_DENIED.name());
                                meta.put("target_resource", request.getRequestURI());
                                meta.put("method", request.getMethod());
                                meta.put("actor_roles", roles);
                                meta.put("status_code", HttpServletResponse.SC_FORBIDDEN);

                                auditService.logSecurityEvent(
                                        new LogSecurityEventRequest(
                                                SecurityEventType.RBAC_DENIED.name(),
                                                "security_alert",
                                                request.getRemoteAddr(),
                                                meta,
                                                actorEmail,
                                                SecurityEventType.RBAC_DENIED.name(),
                                                request.getRequestURI()
                                        ),
                                        actorId,
                                        actorEmail
                                );
                            } catch (Exception ex) {
                                log.debug("Unable to persist RBAC_DENIED audit event: {}", ex.getMessage());
                            }
                        }
                    }

                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    ErrorDetails error = new ErrorDetails(
                        Instant.now(),
                        HttpServletResponse.SC_FORBIDDEN,
                        "Forbidden",
                        "Access is denied. Insufficient administrative privileges.",
                        request.getRequestURI(),
                        null
                    );
                    response.getWriter().write(objectMapper.writeValueAsString(error));
                })
            )
            .authorizeHttpRequests(auth -> {
                // Actuator: unauthenticated health probe only (details hidden unless ADMIN);
                // metrics, prometheus, info, and all other actuator endpoints require ADMIN.
                auth.requestMatchers("/actuator/health", "/actuator/health/**").permitAll();
                auth.requestMatchers("/actuator/**").hasRole("ADMIN");

                // Swagger / OpenAPI: disabled in prod (returns 404 via DispatcherServlet),
                // restricted to ADMIN when enabled in non-prod environments.
                if (docsDisabled) {
                    auth.requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**").permitAll();
                } else {
                    auth.requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**").hasRole("ADMIN");
                }

                // Auth & Kiosk public authentication endpoints
                auth.requestMatchers("/api/v1/auth/**").permitAll();
                auth.requestMatchers("/api/v1/staff/kiosk-auth", "/api/v1/staff/admin-elevation").permitAll();

                // Read-heavy Catalog, MotoMatcher & Pricecheck public terminal endpoints (GET-only)
                auth.requestMatchers(HttpMethod.GET, "/api/v1/motomatcher/**").permitAll();
                auth.requestMatchers(HttpMethod.GET, "/api/v1/inventory/pricecheck").permitAll();
                auth.requestMatchers(HttpMethod.GET, "/api/v1/services/labor/**").permitAll();

                // Granular RBAC guards (SIAA-140)
                auth.requestMatchers("/api/v1/admin/**").hasRole("ADMIN");
                auth.requestMatchers("/api/v1/analytics/**").hasRole("ADMIN");
                auth.requestMatchers("/api/v1/pos/**").hasAnyRole("ADMIN", "CASHIER");
                auth.requestMatchers("/api/v1/shifts/**", "/api/v1/staff/attendance-history").authenticated();

                // Default-deny: all other API and unrecognized routes require authentication
                auth.requestMatchers("/api/v1/**").authenticated();
                auth.anyRequest().authenticated();
            })
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(cookieAuthFilter, SupabaseJwtAuthFilter.class)
            .addFilterAfter(cookieCsrfProtectionFilter, CookieAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        List<String> exactOrigins = parseAllowedOrigins(allowedOriginsRaw);

        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(exactOrigins);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(EXPLICIT_ALLOWED_HEADERS);
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    public static List<String> parseAllowedOrigins(String rawOrigins) {
        if (rawOrigins == null || rawOrigins.isBlank()) {
            return List.of();
        }
        return Arrays.stream(rawOrigins.split(","))
            .map(String::trim)
            .filter(origin -> !origin.isEmpty())
            .filter(origin -> !origin.contains("*"))
            .distinct()
            .toList();
    }
}
