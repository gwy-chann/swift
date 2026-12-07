# Implementation Tasks: Spring Boot API Authorization & Default-Deny Hardening

**Feature**: `140-spring-boot-api-auth-hardening` (`SIAA-140`)

---

## Phase 1: Specification & Design Artifacts
- [x] T001 Provision isolated git worktree `.worktrees/SIAA-140` on `feat/SIAA-140-lock-down-spring-boot-api-auth`
- [x] T002 Author 8-artifact SpecKit package in `specs/140-spring-boot-api-auth-hardening/`

## Phase 2: Configuration & Production Profile Hardening
- [x] T003 Update `swift-backend/src/main/resources/application.yml` with `management.endpoint.health.show-details: when_authorized`, `roles: ADMIN`, `springdoc.*` toggles, and `swift.cors.allowed-origins`
- [x] T004 Create `swift-backend/src/main/resources/application-prod.yml` disabling SpringDoc OpenAPI & Swagger UI and enforcing `when_authorized` health details
- [x] T005 Update `swift-backend/src/main/resources/application-test.yml` to use `when_authorized` health details and explicit test CORS origins
- [x] T006 Wire `SWIFT_CORS_ALLOWED_ORIGINS` into `docker-compose.yml`, `docker-compose.prod.yml`, and `.env.example`

## Phase 3: SecurityFilterChain, RBAC, Ownership Guards & Exception Handling
- [x] T007 Refactor `SecurityConfig.java`: default-deny `.anyRequest().authenticated()`, granular RBAC matchers, Actuator lockdown, prod-disabled Swagger 404 pass-through, `[SECURITY_DENIAL]` logging in `AccessDeniedHandler`, and exact-origin CORS from `SWIFT_CORS_ALLOWED_ORIGINS` with explicit headers
- [x] T008 Annotate `OpenApiConfig.java` with `@ConditionalOnProperty` for `springdoc.api-docs.enabled`
- [x] T009 Update `GlobalExceptionHandler.java` to rethrow `AccessDeniedException` and map `NoResourceFoundException` to HTTP `404`
- [x] T010 Remove `@CrossOrigin(origins = "*")` from `AnalyticsController.java` and add `@PreAuthorize("hasRole('ADMIN')")`; add `@PreAuthorize("hasAnyRole('ADMIN', 'CASHIER')")` to `PosCheckoutController.java`
- [x] T011 Enforce own-user or `ADMIN` authorization checks across all 5 endpoints in `ShiftAttendanceController.java` (including shift ownership verification for `clock-out` and `toggle-break`)

## Phase 4: Security & Regression Test Suite
- [x] T012 Create `ApiSecurityHardeningTests.java` covering Scenario 1 (401 default-deny), Scenario 2 (403 + `[SECURITY_DENIAL]` logging), POS RBAC, Shift own-user enforcement, and strict CORS
- [x] T013 Create `ProdExposureHardeningTests.java` covering Scenario 3 (Swagger/OpenAPI 404, Actuator metrics/prometheus 401/403, `/actuator/health` minimal `{"status":"UP"}`)
- [x] T014 Update `HealthActuatorTests.java`, `AnalyticsControllerTests.java`, `PosCheckoutControllerTests.java`, and `ShiftAttendanceControllerTests.java` for authenticated principals and tightened Actuator security

## Phase 5: Verification, Atomic Commits & PR Delivery
- [x] T015 Execute full `mvn test` in `swift-backend` and verify 100% pass rate on all SIAA-140 security and affected controller suites (53/53 passing)
- [x] T016 Run `graphify . --update` to sync knowledge graph
- [x] T017 Create atomic commits with `[SIAA-140]` traceability, push branch, open PR via `gh pr create`, and prune worktree
