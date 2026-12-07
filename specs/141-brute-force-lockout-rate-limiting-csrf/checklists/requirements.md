# Requirements Quality Checklist: SIAA-141

**Feature**: `141-brute-force-lockout-rate-limiting-csrf` (`[SEC-05]`)
**Date**: 2026-12-08

---

## Completeness & Traceability
- [x] Every Jira acceptance criterion (Scenario 1: Brute-force lockout + 429 + `Retry-After` + `BRUTE_FORCE_LOCKOUT` audit log; Scenario 2: Cross-site forged cookie CSRF → 403) is explicitly mapped to functional requirements (`FR-01`..`FR-04`).
- [x] All three sensitive auth endpoints (`/api/v1/auth/**`, `/api/v1/staff/kiosk-auth`, `/api/v1/staff/admin-elevation`) are explicitly covered by rate limiting and lockout rules.
- [x] Both IP-based and account-based (`profileId` / `email`) lockout keys are specified.
- [x] Cookie flags (`HttpOnly`, `Secure` in prod, `SameSite=Lax`/`Strict`) are specified for every authentication and kiosk session cookie.
- [x] Stateless Bearer JWT requests are explicitly exempted from cookie CSRF enforcement.
- [x] Constant-time credential verification and uniform anti-enumeration error messages are explicitly specified.

## Clarity & Testability
- [x] Exact thresholds are unambiguous: 5 failed attempts in a 15-minute (900s) sliding window → 6th attempt returns HTTP `429 Too Many Requests` with `Retry-After` header.
- [x] Progressive backoff schedule is concrete (15m → 30m → 60m).
- [x] Exact CSRF cookie name (`XSRF-TOKEN`), header name (`X-CSRF-Token`), and HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`) are defined.
- [x] Exact `security_audit_logs` action (`BRUTE_FORCE_LOCKOUT`) and severity (`security_alert`) are defined.
- [x] No UI/design-token changes are required (pure backend/auth hardening), so zero hardcoded hex/rgb values or WCAG regressions are introduced.

## Security Invariants
- [x] Raw PINs, passwords, and CSRF tokens are never logged or persisted in audit metadata.
- [x] Lockout check executes *before* credential verification so locked attackers cannot continue probing via timing side channels.
- [x] Memory bounds (`Caffeine` max size + TTL) prevent OOM DoS via key spraying.
- [x] Production profile (`SPRING_PROFILES_ACTIVE=prod`) enforces `Secure` cookies by default.
