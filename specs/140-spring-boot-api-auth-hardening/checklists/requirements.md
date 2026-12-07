# Requirements Quality Checklist

**Feature**: `140-spring-boot-api-auth-hardening` (`SIAA-140`)
**Last Updated**: 2026-12-08

---

## 1. Security & Authorization Completeness
- [x] Default-deny `.anyRequest().authenticated()` replaces `.anyRequest().permitAll()` in `SecurityConfig`.
- [x] Overly broad `.permitAll()` matchers removed from `/api/v1/pos/**`, `/api/v1/analytics/**`, `/api/v1/shifts/**`, `/api/v1/staff/attendance-history`, and non-health `/actuator/**`.
- [x] `/api/v1/analytics/**` and `/api/v1/admin/**` enforce `hasRole("ADMIN")`.
- [x] `/api/v1/pos/**` enforces `hasAnyRole("ADMIN", "CASHIER")`.
- [x] `/api/v1/shifts/**` and `/api/v1/staff/attendance-history` enforce `authenticated()` PLUS own-user or `ADMIN` ownership verification.
- [x] Unauthenticated requests to protected or unrecognized routes return HTTP `401 Unauthorized` with sanitized `ErrorDetails` JSON.
- [x] Forbidden role or cross-user requests return HTTP `403 Forbidden` with sanitized `ErrorDetails` JSON and emit a structured `[SECURITY_DENIAL]` log event.

## 2. Production Exposure & Actuator Hardening
- [x] `management.endpoint.health.show-details` is set to `when_authorized` with `roles: ADMIN` (never `always`).
- [x] Unauthenticated `GET /actuator/health` returns `200 OK` with ONLY `{"status":"UP"}` (no `components` or DB/disk details).
- [x] Non-health actuator endpoints (`/actuator/metrics`, `/actuator/prometheus`, `/actuator/info`) require `ADMIN` role (`401` unauthenticated, `403` non-admin).
- [x] `application-prod.yml` sets `springdoc.api-docs.enabled: false` and `springdoc.swagger-ui.enabled: false`.
- [x] In `prod` profile, `/swagger-ui/**` and `/v3/api-docs/**` return HTTP `404 Not Found`.

## 3. CORS & Boundary Hygiene
- [x] CORS allowed origins are externalized to `SWIFT_CORS_ALLOWED_ORIGINS` (`swift.cors.allowed-origins`).
- [x] Strict exact-origin matching (`setAllowedOrigins`) is used; wildcard `*` origins and `setAllowedOriginPatterns` are eliminated.
- [x] Explicit allowed headers list replaces `"*"`.
- [x] Controller-level `@CrossOrigin(origins = "*", allowedHeaders = "*")` is removed from `AnalyticsController`.
- [x] `GlobalExceptionHandler` does not swallow `AccessDeniedException` (rethrows to Spring Security) and maps `NoResourceFoundException` to HTTP `404`.

## 4. Verification & Traceability
- [x] Automated JUnit 5 + MockMvc tests cover all 3 Jira Gherkin scenarios plus POS role matrix, Shift own-user enforcement, and CORS exact-origin rejection.
- [x] Existing Spring Boot test suite updated for authenticated test principals and passes 100%.
- [x] Atomic commits reference `[SIAA-140]` across logical layers.
