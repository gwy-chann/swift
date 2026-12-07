# Technical Implementation Plan: Spring Boot API Authorization & Default-Deny Hardening

**Feature**: `140-spring-boot-api-auth-hardening` (`SIAA-140`)
**Target Repository**: `swift-backend` + root Docker/env config

---

## 1. File & Component Modification Map

| Layer | File | Planned Change |
| :--- | :--- | :--- |
| **Security Config** | `swift-backend/src/main/java/com/swift/config/SecurityConfig.java` | Replace `.anyRequest().permitAll()` with `.anyRequest().authenticated()`; remove `.permitAll()` on POS, Analytics, Shifts, Attendance, non-health Actuator, and enabled Swagger; enforce granular RBAC (`ADMIN` for admin/analytics/actuator, `ADMIN`/`CASHIER` for POS, `authenticated` for shifts/attendance); route disabled Swagger paths in prod to 404; add structured `[SECURITY_DENIAL]` logging in `AccessDeniedHandler`; replace wildcard CORS with `SWIFT_CORS_ALLOWED_ORIGINS` exact-origin list and explicit headers. |
| **OpenAPI Config** | `swift-backend/src/main/java/com/swift/config/OpenApiConfig.java` | Add `@ConditionalOnProperty(name = "springdoc.api-docs.enabled", havingValue = "true", matchIfMissing = true)`. |
| **Exception Handler** | `swift-backend/src/main/java/com/swift/common/exception/GlobalExceptionHandler.java` | Rethrow `AccessDeniedException` to Spring Security `AccessDeniedHandler`; add `@ExceptionHandler(NoResourceFoundException.class)` returning HTTP `404` sanitized `ErrorDetails`. |
| **Controllers** | `swift-backend/src/main/java/com/swift/modules/analytics/controller/AnalyticsController.java` | Remove `@CrossOrigin(origins = "*", allowedHeaders = "*", ...)`; add `@PreAuthorize("hasRole('ADMIN')")`. |
| **Controllers** | `swift-backend/src/main/java/com/swift/modules/pos/controller/PosCheckoutController.java` | Add `@PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")`. |
| **Controllers & Guard** | `swift-backend/src/main/java/com/swift/modules/shift/controller/ShiftAttendanceController.java` + `ShiftAttendanceService` | Enforce own-user or `ADMIN` check on `clockIn`, `clockOut`, `toggleBreak`, `getActiveShift`, and `getAttendanceHistory` (using authenticated `SwiftUserPrincipal` / `Authentication` + shift owner verification). |
| **Profiles & Config** | `swift-backend/src/main/resources/application.yml`, `application-prod.yml` (new), `application-test.yml` | Set `management.endpoint.health.show-details: when_authorized`, `roles: ADMIN`, `springdoc.*` defaults, `swift.cors.allowed-origins: ${SWIFT_CORS_ALLOWED_ORIGINS:...}`; disable SpringDoc in `application-prod.yml`. |
| **Infrastructure** | `docker-compose.yml`, `docker-compose.prod.yml`, `.env.example` | Wire `SWIFT_CORS_ALLOWED_ORIGINS` into backend service environment and document in `.env.example`. |

---

## 2. Test Plan

1. **New `ApiSecurityHardeningTests.java`** (`@SpringBootTest`, `@AutoConfigureMockMvc`, `@ActiveProfiles("test")`):
   - **Scenario 1 (401 Default-Deny)**: Unauthenticated calls to `/api/v1/analytics/kpis`, `/api/v1/pos/transactions`, `/api/v1/pos/checkout`, `/api/v1/shifts/active/{id}`, `/api/v1/staff/attendance-history`, `/api/v1/admin/users`, and unrecognized `/api/v1/nonexistent-route` & `/internal/secret` all return `401` with `ErrorDetails`.
   - **Scenario 2 (403 Role Enforcement + Denial Log)**: Authenticated `CASHIER`, `MECHANIC`, and `INVENTORY_CLERK` calling `/api/v1/analytics/kpis` and `/api/v1/admin/users` receive `403` with `ErrorDetails` and emit `[SECURITY_DENIAL]` log line (verified via `OutputCaptureExtension`).
   - **POS Role Guard**: `ADMIN` and `CASHIER` succeed on `/api/v1/pos/services`; `MECHANIC` and `INVENTORY_CLERK` receive `403`.
   - **Shift Own-User / Admin Guard**: Non-admin succeeds for own `staffId` / own `shiftId`, receives `403` for another user's `staffId` or `shiftId`; `ADMIN` succeeds for any `staffId`.
   - **CORS Exact-Origin Enforcement**: Allowed origin receives `Access-Control-Allow-Origin`; unauthorized origin (`https://evil.example.com`) and arbitrary localhost port (`http://localhost:9999`) are rejected; wildcard header is not advertised.
2. **New `ProdExposureHardeningTests.java`** (`@SpringBootTest` with `springdoc.api-docs.enabled=false`, `springdoc.swagger-ui.enabled=false`, `management.endpoint.health.show-details=when_authorized`, `management.endpoint.health.roles=ADMIN`):
   - **Scenario 3 (Prod Lockdown)**: Unauthenticated `/swagger-ui/index.html`, `/swagger-ui.html`, `/v3/api-docs` return `404`; unauthenticated `/actuator/metrics` and `/actuator/prometheus` return `401`; non-admin returns `403`; unauthenticated `/actuator/health` returns `200` with `{"status":"UP"}` and NO `components` field; `ADMIN` `/actuator/health` returns `200` with `components`.
3. **Update Existing Functional Tests**:
   - `HealthActuatorTests.java`: Assert unauthenticated `/actuator/health` returns `{"status":"UP"}` without `components`, unauthenticated `/actuator/metrics` returns `401`, and `ADMIN` `/actuator/metrics` returns `200`.
   - `AnalyticsControllerTests.java`: Add `@WithMockUser(roles = "ADMIN")`.
   - `PosCheckoutControllerTests.java`: Add `@WithMockUser(roles = "CASHIER")`.
   - `ShiftAttendanceControllerTests.java`: Authenticate requests as the test staff principal (`testStaffId`) so functional shift lifecycle tests verify authorized own-user behavior.
