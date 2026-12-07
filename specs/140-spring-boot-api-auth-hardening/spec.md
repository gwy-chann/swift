# Feature Specification: Lock Down Spring Boot API Authorization, Default-Deny SecurityFilterChain & Actuator/Swagger Exposure

**Jira Ticket**: [SIAA-140](https://the-three-devsketeers.atlassian.net/browse/SIAA-140) (`[SEC-04]`)
**Parent Epic**: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136) — Application, Database & Infrastructure Security Hardening (Zero-Exfiltration Defense-in-Depth)
**Feature Directory**: `specs/140-spring-boot-api-auth-hardening`
**Created**: 2026-12-08
**Status**: In Progress

---

## 1. User Story (Mike Cohn Format)

> **As a** Store Administrator,
> **I want to** enforce default-deny authentication and strict role-based authorization on every Spring Boot API, Actuator, and OpenAPI endpoint,
> **So that** unauthenticated callers cannot access POS checkouts, executive analytics, shift attendance history, system metrics, or API schemas.

---

## 2. Background & Security Audit Findings

1. `swift-backend/src/main/java/com/swift/config/SecurityConfig.java` currently configures `.permitAll()` on `/api/v1/pos/**`, `/api/v1/analytics/**`, `/api/v1/shifts/**`, `/api/v1/staff/attendance-history`, `/actuator/**`, `/swagger-ui/**`, `/v3/api-docs/**`, and terminates with `.anyRequest().permitAll()`.
2. `swift-backend/src/main/java/com/swift/modules/analytics/controller/AnalyticsController.java` declares `@CrossOrigin(origins = "*", allowedHeaders = "*", ...)`, overriding centralized CORS controls.
3. `SecurityConfig.corsConfigurationSource()` hardcodes `setAllowedOriginPatterns(List.of("http://localhost:*", "http://127.0.0.1:*"))` and `setAllowedHeaders(List.of("*"))`.
4. `application-test.yml` configures `management.endpoint.health.show-details: always`, and there is no `application-prod.yml` disabling SpringDoc OpenAPI / Swagger UI in production.
5. `GlobalExceptionHandler` has a broad `@ExceptionHandler(Exception.class)` that can intercept `AccessDeniedException` (turning 403 into 500) and `NoResourceFoundException` (turning 404 into 500).

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1: Unauthenticated requests to operational and analytics APIs are rejected with 401
- **Given** a caller has no valid Supabase JWT or authenticated session cookie,
- **When** they call `/api/v1/analytics/**`, `/api/v1/pos/**`, `/api/v1/shifts/**`, `/api/v1/staff/attendance-history`, or any unrecognized route,
- **Then** Spring Security rejects the request with HTTP `401 Unauthorized` and a sanitized `ErrorDetails` JSON payload (`status: 401`, `error: "Unauthorized"`, `message`, `path`, `timestamp`).

### Scenario 2: Non-admin staff cannot access executive analytics or admin endpoints
- **Given** an authenticated user has role `CASHIER`, `MECHANIC`, or `INVENTORY_CLERK` (or generic `STAFF`),
- **When** they request `/api/v1/analytics/**` or `/api/v1/admin/**`,
- **Then** Spring Security responds with HTTP `403 Forbidden` with a sanitized `ErrorDetails` JSON payload and logs a structured authorization denial event (`[SECURITY_DENIAL]`).

### Scenario 3: Swagger/OpenAPI and detailed Actuator endpoints are disabled in production
- **Given** `swift-backend` runs with `SPRING_PROFILES_ACTIVE=prod`,
- **When** an unauthenticated caller requests `/swagger-ui/**`, `/v3/api-docs/**`, `/actuator/metrics`, or `/actuator/prometheus`,
- **Then** Swagger/OpenAPI returns `404 Not Found`, non-health actuator endpoints return `401 Unauthorized` (or `403 Forbidden` for non-admins), and `/actuator/health` returns only `{"status":"UP"}` without internal DB/disk details.

### Scenario 4: Granular Role & Ownership Enforcement for POS and Shift Endpoints
- **Given** an authenticated user invokes POS or Shift endpoints:
  - `/api/v1/pos/**` is accessible only to `ADMIN` and `CASHIER`; `MECHANIC` and `INVENTORY_CLERK` receive `403 Forbidden`.
  - `/api/v1/shifts/**` and `/api/v1/staff/attendance-history` require authentication AND enforce own-user (`principal.id == targetStaffId`) or `ADMIN` role; cross-user shift access or mutation by non-admins returns `403 Forbidden` and logs a denial event.

### Scenario 5: Strict Externalized CORS Policy
- **Given** `SWIFT_CORS_ALLOWED_ORIGINS` is configured with explicit origins,
- **When** a preflight `OPTIONS` or cross-origin request arrives,
- **Then** only exact-matched origins receive `Access-Control-Allow-Origin`, wildcard `*` origins and wildcard headers are prohibited, and controller-level `@CrossOrigin(origins = "*")` annotations are removed.

---

## 4. Functional Requirements

- **FR-01 (Default-Deny Chain)**: Replace `.anyRequest().permitAll()` with `.anyRequest().authenticated()`. Remove `.permitAll()` from `/api/v1/pos/**`, `/api/v1/analytics/**`, `/api/v1/shifts/**`, `/api/v1/staff/attendance-history`, `/actuator/**` (except `/actuator/health/**`), and Swagger/OpenAPI when enabled.
- **FR-02 (Granular RBAC)**:
  - `/api/v1/admin/**` → `hasRole("ADMIN")`
  - `/api/v1/analytics/**` → `hasRole("ADMIN")`
  - `/api/v1/pos/**` → `hasAnyRole("ADMIN", "CASHIER")`
  - `/api/v1/shifts/**` & `/api/v1/staff/attendance-history` → `authenticated()` + own-user or `ADMIN` authorization check
  - `/actuator/health`, `/actuator/health/**` → `permitAll()` (details hidden unless authorized as `ADMIN`)
  - `/actuator/**` (all other actuator endpoints) → `hasRole("ADMIN")`
- **FR-03 (Structured Denial Logging & Sanitized Errors)**: Both `AuthenticationEntryPoint` (401) and `AccessDeniedHandler` (403) return sanitized `ErrorDetails` JSON without stack traces or internal exception details, and `AccessDeniedHandler` logs `[SECURITY_DENIAL]` with principal, roles, HTTP method, URI, and remote IP.
- **FR-04 (Production Swagger & Actuator Lockdown)**: `application-prod.yml` disables `springdoc.api-docs.enabled` and `springdoc.swagger-ui.enabled`, sets `management.endpoint.health.show-details: when_authorized` with `roles: ADMIN`, and ensures `/swagger-ui/**` and `/v3/api-docs/**` return `404` in `prod`.
- **FR-05 (Externalized Exact-Origin CORS)**: Bind `swift.cors.allowed-origins` to `${SWIFT_CORS_ALLOWED_ORIGINS:...}`, enforce exact-origin matching (`setAllowedOrigins`), strip any `*` wildcard entries, use an explicit allowlist of headers, and remove `@CrossOrigin(origins = "*")` from `AnalyticsController`.
- **FR-06 (GlobalExceptionHandler Safety)**: Rethrow `AccessDeniedException` so Spring Security's `AccessDeniedHandler` handles it consistently, and map `NoResourceFoundException` to HTTP `404 Not Found` with sanitized `ErrorDetails`.

---

## 5. Business Invariants & Edge Cases

- Public authentication endpoints (`/api/v1/auth/**`, `/api/v1/staff/kiosk-auth`, `/api/v1/staff/admin-elevation`) and public GET-only terminal lookups (`GET /api/v1/motomatcher/**`, `GET /api/v1/inventory/pricecheck`, `GET /api/v1/services/labor/**`) remain functional for kiosk/terminal operation.
- When a non-admin requests `GET /api/v1/staff/attendance-history` without a `staffId` query parameter, the controller scopes the query strictly to the authenticated principal's own `UUID`. If they pass another user's `staffId`, `403 Forbidden` is returned.
- When a non-admin invokes `POST /api/v1/shifts/clock-out` or `POST /api/v1/shifts/toggle-break` with a `shiftId` belonging to another staff member, `403 Forbidden` is returned before any state mutation occurs.
