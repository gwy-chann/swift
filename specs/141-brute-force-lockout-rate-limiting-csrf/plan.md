# Technical Implementation Plan: SIAA-141

**Feature**: `141-brute-force-lockout-rate-limiting-csrf` (`[SEC-05]`)
**Jira Ticket**: [SIAA-141](https://the-three-devsketeers.atlassian.net/browse/SIAA-141)

---

## 1. Architecture & Filter Chain Ordering

```mermaid
flowchart LR
    Req[HTTP Request] --> CORS[CorsFilter]
    CORS --> JWT[SupabaseJwtAuthFilter]
    JWT --> COOKIE[CookieAuthenticationFilter]
    COOKIE --> CSRF[CookieCsrfProtectionFilter]
    CSRF --> AUTHZ[AuthorizationFilter]
    AUTHZ --> CTRL[Controllers / AuthRateLimitService]
```

1. `SupabaseJwtAuthFilter`: If valid `Authorization: Bearer <jwt>`, sets `SwiftUserPrincipal(source = SUPABASE_JWT)`.
2. `CookieAuthenticationFilter`: If unauthenticated and valid session cookie present, sets `SwiftUserPrincipal(source = SESSION_COOKIE)`.
3. `CookieCsrfProtectionFilter` (NEW):
   - Skips safe methods (`GET`, `HEAD`, `OPTIONS`, `TRACE`).
   - Skips requests authenticated via `AuthSource.SUPABASE_JWT` (stateless Bearer JWT).
   - Enforces on cookie-authenticated requests (`AuthSource.SESSION_COOKIE`, or any request carrying `swift-session-role`, `swift-staff-session`, or `swift_admin_elevated` cookies without Bearer JWT):
     - Validates `Origin` (or `Referer` origin if `Origin` absent) against `SecurityConfig.parseAllowedOrigins(allowedOriginsRaw)`.
     - Validates double-submit token: `XSRF-TOKEN` cookie == `X-CSRF-Token` header (constant-time `MessageDigest.isEqual`).
     - On failure: responds with HTTP `403 Forbidden` + sanitized `ErrorDetails` JSON and logs `[SECURITY_DENIAL]`.

---

## 2. Backend Component Mapping

| Layer | File | Responsibility |
|-------|------|----------------|
| Config | `application.yml`, `application-test.yml` | Add `swift.auth.cookie-secure` (`false` default/test, `true` in `prod`), `swift.auth.rate-limit.*` properties |
| Exception | `com.swift.modules.auth.exception.RateLimitExceededException` | Carries `retryAfterSeconds`, `endpoint`, `message`; mapped by `GlobalExceptionHandler` to HTTP `429` + `Retry-After` header + `ErrorDetails` |
| Security Helper | `com.swift.modules.auth.security.CookieSecurityHelper` | Centralized `ResponseCookie` factory (`HttpOnly`, `Secure`, `SameSite=Lax/Strict`, CSRF token generation & clearing) |
| Security Filter | `com.swift.modules.auth.security.CookieCsrfProtectionFilter` | Double-submit CSRF + `Origin`/`Referer` validation for cookie-authenticated mutations |
| Rate Limit Service | `com.swift.modules.auth.service.AuthRateLimitService` | Caffeine sliding-window failure tracker (5 attempts / 15 min) + progressive lockout (15m/30m/60m) + `BRUTE_FORCE_LOCKOUT` audit logging + injectable `Clock` |
| Auth Services | `AuthService.java`, `StaffAuthService.java` | Wire `AuthRateLimitService`, `CookieSecurityHelper`, constant-time BCrypt/`MessageDigest.isEqual` checks, dummy BCrypt timing pad, uniform error messages |
| Auth Controllers | `AuthController.java`, `StaffAuthController.java` | Pass sanitized client IP to services; add `GET /api/v1/auth/csrf` endpoint |
| Security Config | `SecurityConfig.java` | Register `CookieCsrfProtectionFilter` after `CookieAuthenticationFilter` |
| Exception Handler | `GlobalExceptionHandler.java` | Handle `RateLimitExceededException` → HTTP `429` + `Retry-After` header |
| Next.js Auth | `lib/auth/actions.ts` | Add `secure: process.env.NODE_ENV === "production"` to session cookie writes |

---

## 3. Test Plan (TDD)

1. **`AuthRateLimitServiceTests`** (Unit):
   - 5 failed attempts allowed; 6th attempt throws `RateLimitExceededException` with `retryAfterSeconds` ≈ 900 and persists `BRUTE_FORCE_LOCKOUT` audit log.
   - Lockout triggers by IP (even when rotating target account) AND by account (even when rotating IP).
   - Sliding window expires old failures after 15 minutes (tested deterministically with mutable `Clock`).
   - Progressive backoff escalates 15m → 30m → 60m across consecutive lockouts.
   - Successful auth resets counters.
2. **`BruteForceAndCsrfHardeningTests`** (Integration via `@SpringBootTest` + `MockMvc`):
   - **Scenario 1**: 5 consecutive failed attempts on `/api/v1/staff/kiosk-auth`, `/api/v1/staff/admin-elevation`, and `/api/v1/auth/login` → 6th attempt returns `429 Too Many Requests` + `Retry-After` header + `BRUTE_FORCE_LOCKOUT` row in `security_audit_logs`.
   - **Scenario 2**: Cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` from untrusted `Origin` or without matching `XSRF-TOKEN`/`X-CSRF-Token` returns `403 Forbidden` + `[SECURITY_DENIAL]` log.
   - **Scenario 3**: Cookie-authenticated mutation WITH matching `XSRF-TOKEN` cookie + `X-CSRF-Token` header + trusted `Origin` succeeds; stateless Bearer JWT mutation without CSRF cookie/header succeeds; safe `GET` succeeds without CSRF token.
   - **Scenario 4**: Login, kiosk-auth, admin-elevation, and `/api/v1/auth/csrf` emit `HttpOnly`, `SameSite=Lax`/`Strict` (`Secure` verified in `ProdCookieSecurityTests` with `@ActiveProfiles("prod")`).
   - **Scenario 5**: Unknown vs. existing accounts return identical uniform error messages and codes on `/api/v1/staff/kiosk-auth` and `/api/v1/auth/login`.
3. **Existing Test Suite Compatibility**:
   - Update `ShiftAttendanceControllerTests` (and any other cookie-based mutation test) to include valid `XSRF-TOKEN` cookie + `X-CSRF-Token` header.
   - Run full `mvn test` and Next.js tests (`npx tsc --noEmit` / vitest) to confirm zero regressions.
