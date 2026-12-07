# Implementation Tasks: SIAA-141

**Feature**: `141-brute-force-lockout-rate-limiting-csrf` (`[SEC-05]`)
**Jira Ticket**: [SIAA-141](https://the-three-devsketeers.atlassian.net/browse/SIAA-141)

---

## Phase 1: Configuration & Core Security Primitives
- [x] **T01**: Add `swift.auth.cookie-secure` (true in `prod`, false in default/`test`) and `swift.auth.rate-limit.*` properties to `application.yml` and `application-test.yml`.
- [x] **T02**: Create `RateLimitExceededException` and map it in `GlobalExceptionHandler` to HTTP `429 Too Many Requests` with `Retry-After` header and sanitized `ErrorDetails`.
- [x] **T03**: Create `CookieSecurityHelper` using Spring `ResponseCookie` for `HttpOnly`, `Secure` (prod), `SameSite=Lax`/`Strict` session cookies, `XSRF-TOKEN` generation/issuance, and logout cookie clearing.

## Phase 2: Sliding-Window Brute-Force Rate Limiting & Audit Logging
- [x] **T04**: Implement `AuthRateLimitService` backed by Caffeine (`maximumSize=50_000`, `expireAfterAccess=2h`) with 15-minute sliding window, 5-attempt threshold, dual IP + Account keying, progressive backoff (15m → 30m → 60m), injectable `Clock`, and `BRUTE_FORCE_LOCKOUT` persistence to `security_audit_logs`.
- [x] **T05**: Wire `AuthRateLimitService`, `CookieSecurityHelper`, constant-time BCrypt/`MessageDigest.isEqual` verification, dummy BCrypt timing pad, and uniform anti-enumeration error messages into `AuthService`, `StaffAuthService`, `AuthController`, and `StaffAuthController` (including `GET /api/v1/auth/csrf`).

## Phase 3: Cookie CSRF Protection & SecurityFilterChain Integration
- [x] **T06**: Implement `CookieCsrfProtectionFilter` enforcing trusted `Origin`/`Referer` validation against `swift.cors.allowed-origins` AND constant-time double-submit token verification (`XSRF-TOKEN` cookie == `X-CSRF-Token` header) for cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` requests while bypassing stateless Bearer JWT requests.
- [x] **T07**: Register `CookieCsrfProtectionFilter` in `SecurityConfig` after `CookieAuthenticationFilter`.
- [x] **T08**: Add `secure: process.env.NODE_ENV === "production"` to Next.js `lib/auth/actions.ts` `setSessionCookies`.

## Phase 4: TDD Verification & Regression Suite
- [x] **T09**: Write `AuthRateLimitServiceTests` (unit tests for sliding window, IP/account dual keying, progressive backoff, reset on success, audit log persistence).
- [x] **T10**: Write `BruteForceAndCsrfHardeningTests` (integration tests for Scenario 1–5: 429 + `Retry-After` + `BRUTE_FORCE_LOCKOUT` across all 3 endpoints, 403 CSRF rejections, valid double-submit + Bearer JWT bypass, cookie flags, anti-enumeration).
- [x] **T11**: Write `ProdCookieSecurityTests` verifying `Secure`, `HttpOnly`, and `SameSite` flags under prod cookie-secure settings and verifying `application.yml` prod profile defaults.
- [x] **T12**: Update `ShiftAttendanceControllerTests` to include valid double-submit CSRF token headers/cookies for cookie-authenticated mutations.
- [x] **T13**: Run targeted SIAA-141 Spring Boot security suite (67/67 passed), full Spring Boot suite, and Next.js `npx tsc --noEmit` + auth tests to confirm zero regressions.
