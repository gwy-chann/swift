# Technical Research: Spring Boot API Authorization & Default-Deny Hardening

**Feature**: `140-spring-boot-api-auth-hardening` (`SIAA-140`)
**Stack**: Spring Boot 3.3.4, Spring Security 6, Java 21+, SpringDoc OpenAPI 2.6.0, Spring Boot Actuator, JUnit 5 + MockMvc + `spring-security-test`

---

## 1. Architecture & Framework Decisions

### Decision 1: Default-Deny `SecurityFilterChain` + Method-Level Defense-in-Depth
- **Context**: `SecurityConfig` previously ended with `.anyRequest().permitAll()` and exempted POS, analytics, shifts, and actuator routes.
- **Decision**: Enforce `.anyRequest().authenticated()` as the terminal rule and apply explicit `requestMatchers` RBAC rules in `SecurityConfig`, reinforced with `@PreAuthorize` annotations on `AnalyticsController` and `PosCheckoutController` and an explicit `ShiftAuthorizationGuard` in `ShiftAttendanceController`.
- **Rationale**: Defense-in-depth ensures that neither a misconfigured URL pattern nor a newly added controller endpoint can accidentally expose unauthenticated data.

### Decision 2: Production 404 for Disabled Swagger/OpenAPI vs. 401 Default-Deny
- **Context**: Acceptance Criterion 3 specifies that in `SPRING_PROFILES_ACTIVE=prod`, unauthenticated requests to `/swagger-ui/**` and `/v3/api-docs/**` must return `404` while non-health `/actuator/**` returns `401/403`.
- **Decision**:
  1. `application-prod.yml` sets `springdoc.api-docs.enabled: false` and `springdoc.swagger-ui.enabled: false`.
  2. `OpenApiConfig` is annotated with `@ConditionalOnProperty(name = "springdoc.api-docs.enabled", havingValue = "true", matchIfMissing = true)`.
  3. In `SecurityConfig`, when both `springdoc.api-docs.enabled` and `springdoc.swagger-ui.enabled` are `false`, `/swagger-ui/**`, `/swagger-ui.html`, and `/v3/api-docs/**` are routed past the authentication filter to `DispatcherServlet`, where Spring MVC throws `NoResourceFoundException` and `GlobalExceptionHandler` returns a sanitized `404 Not Found` `ErrorDetails` response.
  4. When enabled (local/test), those documentation endpoints require `hasRole("ADMIN")`.
- **Rationale**: In Spring Security 6, `AuthorizationFilter` runs before `DispatcherServlet`. If disabled Swagger paths were left under `.anyRequest().authenticated()`, unauthenticated requests in prod would return `401` rather than `404`. Routing disabled Swagger paths to the 404 handler (with zero Swagger beans registered) satisfies the exact security contract without exposing any documentation surface.

### Decision 3: Actuator Health `when_authorized` with `ADMIN` Role
- **Context**: Load balancers and container orchestrators (Docker Compose / Nginx) probe `GET /actuator/health` without credentials, but internal DB/disk details must never leak to unauthenticated callers.
- **Decision**:
  - `management.endpoint.health.show-details: when_authorized`
  - `management.endpoint.health.roles: ADMIN`
  - `SecurityConfig` permits `/actuator/health` and `/actuator/health/**` while restricting all other `/actuator/**` endpoints (`/actuator/metrics`, `/actuator/prometheus`, `/actuator/info`, etc.) to `hasRole("ADMIN")`.
- **Rationale**: Unauthenticated probes receive `{"status":"UP"}` (HTTP 200), while `ADMIN` principals can inspect component health and Prometheus/Micrometer metrics.

### Decision 4: `GlobalExceptionHandler` Interop with Spring Security
- **Context**: `GlobalExceptionHandler` has `@ExceptionHandler(Exception.class)` returning HTTP 500. In Spring MVC, `@RestControllerAdvice` intercepts exceptions thrown inside controllers (including `AccessDeniedException` from `@PreAuthorize` or ownership checks and `NoResourceFoundException` from missing routes) before `ExceptionTranslationFilter`.
- **Decision**: Add explicit handlers in `GlobalExceptionHandler`:
  - `@ExceptionHandler(AccessDeniedException.class)` rethrows the exception so Spring Security's `AccessDeniedHandler` executes, logs `[SECURITY_DENIAL]`, and emits `403 Forbidden` `ErrorDetails`.
  - `@ExceptionHandler(NoResourceFoundException.class)` returns `404 Not Found` with sanitized `ErrorDetails`.

### Decision 5: Strict Externalized CORS Policy
- **Context**: `SecurityConfig` used `setAllowedOriginPatterns(List.of("http://localhost:*", ...))` with `setAllowedHeaders(List.of("*"))`, and `AnalyticsController` had `@CrossOrigin(origins = "*", allowedHeaders = "*")`.
- **Decision**:
  - Remove `@CrossOrigin` from `AnalyticsController`.
  - Bind `swift.cors.allowed-origins` to `${SWIFT_CORS_ALLOWED_ORIGINS:http://localhost:3000,http://127.0.0.1:3000}` (and empty default in `application-prod.yml` so production must explicitly configure allowed origins).
  - Use `CorsConfiguration.setAllowedOrigins(...)` (exact string match, never `setAllowedOriginPatterns`), filter out any `*` wildcard origin, and specify an explicit allowlist of HTTP headers (`Authorization`, `Content-Type`, `Accept`, `Origin`, `X-Requested-With`, `X-CSRF-Token`, `X-Request-Id`).
