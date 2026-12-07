# Architecture Research & Technical Decisions: SIAA-141

**Feature**: `141-brute-force-lockout-rate-limiting-csrf` (`SIAA-141` / `[SEC-05]`)
**Date**: 2026-12-08

---

## 1. Stack Constraints

- **Backend**: Spring Boot 3.3.4, Java 21, Spring Security 6, Caffeine (`com.github.ben-manes.caffeine:caffeine` already in `pom.xml`), JPA/Hibernate + PostgreSQL (H2 in `test` profile).
- **Frontend**: Next.js App Router (`lib/auth/actions.ts`, `lib/api-client.ts`) communicating via Strangler Proxy / direct REST calls.
- **Prior Hardening Dependencies**:
  - `SIAA-139` (`SecretPolicyValidator.isRelaxedProfile(environment)`) defines fail-closed non-local profile checks (`local`/`test` vs `prod`/default).
  - `SIAA-140` (`SecurityConfig`) already configures default-deny `SecurityFilterChain`, `parseAllowedOrigins`, `EXPLICIT_ALLOWED_HEADERS` (which ALREADY includes `"X-CSRF-Token"`!), and `[SECURITY_DENIAL]` logging.

---

## 2. Key Architectural Decisions

### Decision 1: Caffeine-Backed Sliding-Window Rate Limiter & Progressive Lockout Engine
- **Options Considered**:
  1. Add external `bucket4j-core` Maven dependency.
  2. Implement a dedicated `AuthRateLimitService` backed by `Caffeine` (already bundled in `pom.xml`) with per-key synchronized sliding-window timestamp queues (`Deque<Instant>`) + progressive lockout state + injectable `java.time.Clock`.
- **Decision**: **Option 2 (Caffeine-backed `AuthRateLimitService`)**.
- **Rationale**:
  - Zero new transitive dependencies or Maven Central network requirements.
  - Exact semantics for the Jira requirement: *"5 consecutive invalid credentials within 15 minutes → 6th attempt returns HTTP 429 with `Retry-After` and writes `BRUTE_FORCE_LOCKOUT` to `security_audit_logs`"*.
  - Token-bucket algorithms (like Bucket4j) count *all* requests (including successful ones) unless manually split, whereas a sliding-window failure tracker cleanly distinguishes failed credential attempts (triggering progressive 15m → 30m → 60m lockouts and resetting on success) from general burst rate limiting on `/api/v1/auth/**`.
  - Injectable `Clock` allows deterministic, zero-sleep tests for 15-minute window expiration and progressive backoff!
  - Caffeine `maximumSize(50_000)` + `expireAfterAccess(2, HOURS)` bounds heap usage under distributed DDoS/spraying.

### Decision 2: Custom `CookieCsrfProtectionFilter` vs. Spring Security's Default `CsrfFilter`
- **Options Considered**:
  1. Enable Spring Security's built-in `.csrf(csrf -> csrf.csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse()))` with `RequestMatcher` excluding Bearer JWT requests.
  2. Implement a dedicated `CookieCsrfProtectionFilter` (`OncePerRequestFilter`) registered right after `CookieAuthenticationFilter` in `SecurityFilterChain`.
- **Decision**: **Option 2 (`CookieCsrfProtectionFilter`)**.
- **Rationale**:
  - Spring Security's default `CsrfFilter` runs *before* `SupabaseJwtAuthFilter` and `CookieAuthenticationFilter`, so it does not yet know whether `SecurityContextHolder` was populated via `AuthSource.SUPABASE_JWT` or `AuthSource.SESSION_COOKIE`, and it does not enforce `Origin`/`Referer` exact-origin validation against `swift.cors.allowed-origins`!
  - By placing `CookieCsrfProtectionFilter` directly after `CookieAuthenticationFilter`:
    - Pure `Authorization: Bearer <valid JWT>` requests (`AuthSource.SUPABASE_JWT`) are unambiguously identified and bypass CSRF completely (stateless).
    - Cookie-authenticated requests (`AuthSource.SESSION_COOKIE`) undergo BOTH:
      1. Trusted `Origin` / `Referer` validation against `SecurityConfig.parseAllowedOrigins(allowedOriginsRaw)`.
      2. Constant-time double-submit cookie verification (`XSRF-TOKEN` cookie == `X-CSRF-Token` header via `MessageDigest.isEqual`).
    - Rejections emit consistent `ErrorDetails` JSON (HTTP 403) and `[SECURITY_DENIAL]` structured logs matching `SIAA-140`.

### Decision 3: `ResponseCookie` via `HttpHeaders.SET_COOKIE`
- **Rationale**: Jakarta Servlet `Cookie` lacks portable `SameSite` support across servlet containers, whereas Spring's `ResponseCookie.from(name, value).httpOnly(...).secure(...).sameSite(...).path("/").maxAge(...).build().toString()` emits RFC 6265bis compliant `Set-Cookie` headers that Spring MockMvc `cookie()` matchers and all modern browsers parse reliably.
- **Profile Defaults**:
  - `application.yml` (default): `swift.auth.cookie-secure: ${SWIFT_COOKIE_SECURE:false}` (overridden to `true` in `prod` profile block!).
  - `application-test.yml`: `swift.auth.cookie-secure: false` (allows HTTP MockMvc tests while `prod` profile tests verify `Secure` is emitted).

### Decision 4: Constant-Time Verification & Timing-Attack Mitigation
- Pre-compute a valid BCrypt dummy hash at `StaffAuthService` / `AuthService` startup (`passwordEncoder.encode("swift-dummy-timing-pad")`).
- Whenever a lookup misses (unknown UUID, unknown email, or malformed UUID), run `passwordEncoder.matches(candidate, dummyBcryptHash)` before returning the uniform failure response.
- Replace all `String.equals` comparisons on PINs/passwords with `passwordEncoder.matches(...)` (for BCrypt hashes) or `MessageDigest.isEqual(...)` (for non-BCrypt configured values).
