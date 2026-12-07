# Feature Specification: Brute-Force Lockout, PIN/Auth Rate Limiting & Cookie CSRF Protection

**Jira Ticket**: [SIAA-141](https://the-three-devsketeers.atlassian.net/browse/SIAA-141) (`[SEC-05]`)
**Parent Epic**: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136) — Application, Database & Infrastructure Security Hardening (Zero-Exfiltration Defense-in-Depth)
**Feature Directory**: `specs/141-brute-force-lockout-rate-limiting-csrf`
**Created**: 2026-12-08
**Status**: In Progress

---

## 1. User Story (Mike Cohn Format)

> **As a** Shop-Floor Cashier & Store Administrator,
> **I want to** protect login, kiosk PIN, and admin elevation endpoints with brute-force rate limiting/lockouts and protect cookie-authenticated mutations against CSRF,
> **So that** attackers cannot brute-force 4-digit staff PINs or hijack an active admin browser session to execute unauthorized transactions or role changes.

---

## 2. Background & Security Audit Findings

1. `POST /api/v1/staff/kiosk-auth`, `POST /api/v1/staff/admin-elevation`, and `/api/v1/auth/**` (notably `POST /api/v1/auth/login`) currently have no sliding-window rate limiting or failed-attempt lockout windows. A 4-digit numeric PIN has only 10,000 combinations and can be exhausted in seconds without throttling.
2. `SecurityConfig.java` disables CSRF globally (`.csrf(AbstractHttpConfigurer::disable)`) while `CookieAuthenticationFilter` accepts session cookies (`swift-session-role`, `swift-staff-session`, `swift_admin_elevated`) for authenticated API calls, leaving browser-held sessions vulnerable to cross-site request forgery (CSRF).
3. `AuthService.java` and `StaffAuthService.java` emit cookies via raw `jakarta.servlet.http.Cookie` without `SameSite=Lax`/`Strict` and without `Secure` enforcement in production profiles.
4. `StaffAuthService.java` uses non-constant-time `String.equals` for legacy PIN checks and demo/relaxed credentials, returns distinct messages when an account is inactive vs. invalid credentials, and skips BCrypt verification when a profile ID is unknown (enabling timing and error-message enumeration).

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1: Repeated failed PIN or login attempts trigger temporary lockout and audit logging
- **Given** a client submits 5 consecutive invalid credentials to `/api/v1/staff/kiosk-auth`, `/api/v1/staff/admin-elevation`, or `/api/v1/auth/login` within 15 minutes,
- **When** a 6th attempt is submitted from the same IP or targeting the same staff account,
- **Then** the API responds with HTTP `429 Too Many Requests` with a `Retry-After` header (seconds remaining) and writes a `BRUTE_FORCE_LOCKOUT` entry (`severity: "security_alert"`) to `security_audit_logs`.

### Scenario 2: Cross-site forged cookie requests to mutating endpoints are blocked
- **Given** an admin has an active session cookie in their browser,
- **When** a malicious third-party origin submits a `POST`, `PUT`, `PATCH`, or `DELETE` request to `/api/v1/**` without a valid CSRF token or matching trusted `Origin` header,
- **Then** the backend rejects the request with HTTP `403 Forbidden` with a sanitized `ErrorDetails` payload and logs a `[SECURITY_DENIAL]` warning.

### Scenario 3: Legitimate cookie-authenticated mutations and stateless Bearer JWT mutations succeed
- **Given** an authenticated admin or staff member:
  - When submitting a `POST`/`PUT`/`PATCH`/`DELETE` with a valid session cookie, matching `XSRF-TOKEN` cookie and `X-CSRF-Token` header, and a trusted `Origin` (or no cross-site `Origin`/`Referer`), the request proceeds normally.
  - When submitting a `POST`/`PUT`/`PATCH`/`DELETE` with a valid `Authorization: Bearer <Supabase JWT>` header (stateless JWT auth), the request bypasses cookie CSRF checks and proceeds normally.
  - When submitting `GET`, `HEAD`, or `OPTIONS` requests, CSRF validation is not applied.

### Scenario 4: Authentication and kiosk session cookies enforce HttpOnly, Secure (in prod), and SameSite flags
- **Given** a user authenticates via `/api/v1/auth/login`, `/api/v1/staff/kiosk-auth`, or `/api/v1/staff/admin-elevation`,
- **When** `Set-Cookie` headers are issued,
- **Then** `swift-session-role`, `swift-staff-session`, and `swift_admin_elevated` include `HttpOnly`, `SameSite=Lax` (or `SameSite=Strict` for `swift_admin_elevated`), and `Secure` when `swift.auth.cookie-secure=true` (default `true` in `prod` profile). The `XSRF-TOKEN` double-submit cookie includes `SameSite=Lax`, `Secure` (in `prod`), and `HttpOnly=false` so same-origin browser clients can echo it in `X-CSRF-Token`.

### Scenario 5: Constant-time credential verification and uniform error messages prevent enumeration
- **Given** a caller probes `/api/v1/staff/kiosk-auth` or `/api/v1/auth/login` with nonexistent vs. existing employee IDs / emails and invalid credentials,
- **When** verification fails,
- **Then** the backend performs constant-time comparison (BCrypt / `MessageDigest.isEqual`, including dummy BCrypt verification for unknown accounts) and returns uniform, non-enumerating error messages (`INVALID_PIN` / `INVALID_CREDENTIALS`).

---

## 4. Functional Requirements

- **FR-01 (Sliding-Window Rate Limiting & Brute-Force Lockout)**:
  - Track failed credential attempts in a 15-minute sliding window (`windowSeconds = 900`, `maxAttempts = 5`) keyed independently by:
    1. `(endpoint, clientIp)` — prevents single-IP credential stuffing across multiple accounts.
    2. `(endpoint, accountKey)` — prevents distributed brute-force targeting a single `profileId` or normalized `email`.
  - After 5 failed attempts within 15 minutes, subsequent attempts (6th+) are blocked with HTTP `429 Too Many Requests`, a numeric `Retry-After` response header, and a sanitized JSON body (`status: 429`, `error: "Too Many Requests"`, `code: "BRUTE_FORCE_LOCKOUT"`, `message`, `path`, `timestamp`).
  - Support progressive backoff on repeated lockouts after expiry: Level 1 = 15 min (900s), Level 2 = 30 min (1800s), Level 3+ = 60 min (3600s).
  - Reset failed attempt counters upon successful authentication for that `(endpoint, accountKey)` and `(endpoint, clientIp)`.
  - Persist a `BRUTE_FORCE_LOCKOUT` audit row into `security_audit_logs` (`severity = "security_alert"`, `action = "BRUTE_FORCE_LOCKOUT"`, `terminalIp`, structured metadata without raw secrets).
  - Apply general sliding-window rate limiting on `/api/v1/auth/**` (e.g., `/api/v1/auth/csrf`, `/api/v1/auth/logout`) to prevent abuse while preserving normal operation.

- **FR-02 (Cookie Security Attributes)**:
  - Centralize cookie creation in a `CookieSecurityHelper` using Spring's `ResponseCookie` builder.
  - Enforce `HttpOnly=true`, `SameSite=Lax` (and `SameSite=Strict` for `swift_admin_elevated`), `Path=/`, and profile-driven `Secure` (`swift.auth.cookie-secure: false` in `local`/`test`, `true` in `prod`).
  - Clear all auth cookies (`swift-session-role`, `swift-user-name`, `swift-staff-session`, `swift_admin_elevated`, `XSRF-TOKEN`) with `Max-Age=0` and matching security attributes on logout.
  - Align Next.js `lib/auth/actions.ts` `setSessionCookies` to include `secure: process.env.NODE_ENV === "production"`.

- **FR-03 (Cookie CSRF Protection — Double-Submit Token + Origin/Referer Validation)**:
  - Implement a dedicated `CookieCsrfProtectionFilter` executing after `CookieAuthenticationFilter` in `SecurityConfig`.
  - Only enforce on state-changing HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`).
  - Bypass CSRF enforcement when the request is authenticated via stateless Bearer JWT (`SwiftUserPrincipal.AuthSource.SUPABASE_JWT`).
  - For cookie-authenticated requests (`SwiftUserPrincipal.AuthSource.SESSION_COOKIE`, or any request carrying SWIFT session cookies without Bearer JWT):
    1. Validate `Origin` header (if present) or `Referer` origin (if `Origin` absent and `Referer` present) against `swift.cors.allowed-origins` exact-match allowlist. Reject mismatches with `403 Forbidden`.
    2. Require both `XSRF-TOKEN` cookie and `X-CSRF-Token` request header to be present, non-blank, and equal via constant-time `MessageDigest.isEqual`. Reject mismatches or missing tokens with `403 Forbidden`.
  - Expose `GET /api/v1/auth/csrf` to issue/refresh the `XSRF-TOKEN` cookie (256-bit `SecureRandom`, URL-safe Base64) and return `{"csrfToken": "..."}`. Also automatically issue `XSRF-TOKEN` cookie on successful `/api/v1/auth/login`, `/api/v1/staff/kiosk-auth`, and `/api/v1/staff/admin-elevation`.
  - Return sanitized `ErrorDetails` (403) and log `[SECURITY_DENIAL]` on every CSRF rejection.

- **FR-04 (Constant-Time Verification & Anti-Enumeration)**:
  - Use BCrypt (`PasswordEncoder.matches`) for BCrypt-hashed PINs/passwords and `MessageDigest.isEqual` for configured elevation secrets / legacy values.
  - Execute a dummy BCrypt check (`PasswordEncoder.matches(candidate, DUMMY_BCRYPT_HASH)`) when an account does not exist or fails pre-check so response timing is uniform.
  - Return identical error messages and status codes for unknown vs. wrong credentials on `/api/v1/auth/login` and `/api/v1/staff/kiosk-auth`.

---

## 5. Business Invariants & Edge Cases

- **Client IP Extraction**: Prefer the first IP in `X-Forwarded-For` when present and non-blank; otherwise fall back to `HttpServletRequest.getRemoteAddr()`. Trim and sanitize before using as a rate-limit key or audit IP.
- **No Secret Leakage**: Raw passwords, raw 4-digit PINs, and raw CSRF tokens MUST NEVER appear in logs, `ErrorDetails`, or `security_audit_logs.metadata`.
- **Bounded Memory**: In-memory rate-limit/lockout state MUST use Caffeine with `maximumSize` and `expireAfterAccess` bounds so IP/account spraying cannot exhaust JVM heap.
- **Non-Blocking Audit Resilience**: If `security_audit_logs` persistence fails unexpectedly, the HTTP `429` lockout enforcement MUST STILL hold (fail-closed on lockout, log warning on audit DB error).
- **Empty/Malformed Input**: Empty credentials (e.g., blank elevation password or non-4-digit PIN validation failure) still count against IP rate limits or return `400 Bad Request` without bypassing active lockouts (check lockout BEFORE validating credentials!).
