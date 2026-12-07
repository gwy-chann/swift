# Quickstart & Verification Guide: Brute-Force Lockout, Rate Limiting & Cookie CSRF Protection

**Feature**: `141-brute-force-lockout-rate-limiting-csrf` (`SIAA-141` / `[SEC-05]`)

---

## 1. Run Targeted SIAA-141 Security Tests

```powershell
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\openjdk-23.0.2"
$env:PATH = "$env:USERPROFILE\.m2\apache-maven-3.9.9\bin;$env:JAVA_HOME\bin;$env:PATH"
cd swift-backend
mvn test "-Dtest=AuthRateLimitServiceTests,BruteForceAndCsrfHardeningTests,ProdCookieSecurityTests,AuthControllerTests,StaffAuthControllerTests,ApiSecurityHardeningTests,ShiftAttendanceControllerTests"
```

## 2. Run Full Spring Boot Test Suite

```powershell
mvn test
```

## 3. Manual Verification Walkthrough

1. **Brute-Force Lockout (Scenario 1)**:
   - Send 5 invalid `POST /api/v1/staff/kiosk-auth` requests with `{"profileId":"00000000-0000-0000-0000-000000000002","pin":"9999"}` → HTTP `400`.
   - Send a 6th request from the same IP or targeting the same `profileId` → HTTP `429 Too Many Requests` with `Retry-After: 900` header.
   - Query `security_audit_logs` → verify `action = 'BRUTE_FORCE_LOCKOUT'`, `severity = 'security_alert'`.
2. **CSRF Protection (Scenario 2)**:
   - Authenticate via `POST /api/v1/auth/login` → inspect `Set-Cookie` headers for `swift-session-role` (`HttpOnly; SameSite=Lax`) and `XSRF-TOKEN` (`SameSite=Lax`).
   - Send `POST /api/v1/shifts/clock-in` with session cookie and `Origin: https://evil.example.com` (or omitting `X-CSRF-Token`) → HTTP `403 Forbidden`.
   - Send `POST /api/v1/shifts/clock-in` with session cookie, `Origin: http://localhost:3000`, `Cookie: XSRF-TOKEN=<tok>`, and `X-CSRF-Token: <tok>` → succeeds.
3. **Production Cookie `Secure` Flag**:
   - Start with `SPRING_PROFILES_ACTIVE=prod` → verify `Set-Cookie` headers include `Secure`, `HttpOnly`, and `SameSite=Lax` (or `SameSite=Strict` for `swift_admin_elevated`).
