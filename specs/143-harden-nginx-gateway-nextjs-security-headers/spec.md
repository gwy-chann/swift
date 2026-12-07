# Feature Specification: Harden Nginx Strangler Gateway & Next.js HTTP Security Headers

**Feature Branch**: `feat/SIAA-143-harden-nginx-gateway-security-headers`
**Jira Ticket**: [SIAA-143](https://the-three-devsketeers.atlassian.net/browse/SIAA-143) (`[SEC-07]`)
**Parent Epic**: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136) — Application, Database & Infrastructure Security Hardening (Zero-Exfiltration Defense-in-Depth)
**Created**: 2026-12-08
**Status**: Draft → Ready for Planning

---

## 1. User Story (Mike Cohn Format)

**As an** Infrastructure & Security Administrator,
**I want to** harden the Nginx Strangler Gateway and Next.js responses with TLS/HTTPS, strict HTTP security headers, perimeter rate limiting, and internal-only actuator/documentation routing,
**so that** traffic cannot be sniffed over plaintext HTTP, browsers block XSS/clickjacking/MIME-sniffing attacks, and scraping or DoS floods are throttled at the edge.

---

## 2. Background & Audit Findings

A security audit of the SWIFT perimeter identified the following gaps:
1. `gateway/nginx-strangler-gateway.conf` currently listens only on plaintext HTTP port 80 with no TLS 1.2/1.3 termination or HTTP-to-HTTPS 301 redirect.
2. `/actuator/` is proxied publicly without CIDR/IP access restrictions, and `/swagger-ui/` (and `/v3/api-docs`) lack perimeter access controls.
3. Nginx omits `server_tokens off`, `client_max_body_size`, and `limit_req_zone` perimeter rate limiting.
4. Internal architecture telemetry headers (`X-Swift-Canary-Stage` and `X-Swift-Fallback`) and upstream server/powered-by banners are leaked in production HTTP responses.
5. Neither `gateway/nginx-strangler-gateway.conf` nor `next.config.ts` emits hardened HTTP security headers (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), and Next.js does not suppress `X-Powered-By`.
6. `docker-compose.prod.yml` exposes port 443 on `strangler-gateway` without mounting TLS certificates (`NGINX_TLS_CERT_DIR`).

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1: All responses include hardened HTTP security headers and suppress version/canary leaks
- **Given** a user or scanner requests any page or API endpoint through the Nginx gateway (or directly from Next.js),
- **When** the HTTP response headers are inspected,
- **Then** `Strict-Transport-Security` (in HTTPS/production), `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` are present,
- **And** `Server` version tokens, `X-Powered-By`, and internal `X-Swift-Canary-Stage` / `X-Swift-Fallback` headers are suppressed in production responses.

### Scenario 2: External access to `/actuator/` and abusive request floods are blocked at the gateway
- **Given** an external client sends requests to `/actuator/prometheus` or `/swagger-ui/` or exceeds the configured per-IP rate limit on `/api/v1/auth/**`, `/api/v1/staff/kiosk-auth`, or `/api/v1/analytics/**`,
- **When** Nginx processes the requests,
- **Then** `/actuator/**`, `/swagger-ui/**`, and `/v3/api-docs` return HTTP `403 Forbidden` for non-internal IPs (only `127.0.0.1`, `::1`, and `172.16.0.0/12` are permitted),
- **And** abusive request bursts return HTTP `429 Too Many Requests`.

### Scenario 3: Plaintext HTTP traffic is redirected to TLS 1.2/1.3 HTTPS with bounded request sizes
- **Given** a client connects to the Nginx Strangler Gateway on port 80,
- **When** Nginx handles the HTTP request,
- **Then** Nginx responds with an HTTP `301 Moved Permanently` redirect to `https://$host$request_uri`,
- **And** the HTTPS listener on port 443 enforces `TLSv1.2 TLSv1.3` only (disabling TLS 1.0/1.1 and SSLv3) with `client_max_body_size 5m`.

### Scenario 4: Direct Next.js deployments enforce matching security headers without breaking SWIFT features
- **Given** SWIFT is deployed directly via Next.js (`next.config.ts`),
- **When** Next.js serves any route (`/:path*`),
- **Then** `next.config.ts` `headers()` emits matching `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (allowing `camera=(self)` for the POS mobile companion barcode scanner while denying microphone, geolocation, payment, USB, and sensors), and `Strict-Transport-Security` (when `NODE_ENV === 'production'`),
- **And** `poweredByHeader` is set to `false` so `X-Powered-By: Next.js` is never emitted.

---

## 4. Functional & Security Invariants

| ID | Invariant | Verification |
| --- | --- | --- |
| INV-1 | `server_tokens off` MUST be enabled in Nginx `http` block; upstream `Server` and `X-Powered-By` MUST be hidden via `proxy_hide_header`. | Static config & unit test |
| INV-2 | `X-Swift-Canary-Stage` and `X-Swift-Fallback` MUST NOT be emitted as HTTP response headers in production (`nginx-strangler-gateway.conf`). Canary stage remains logged internally via Nginx variable `$swift_canary_stage`. | Static config & unit test |
| INV-3 | Port 80 MUST unconditionally `return 301 https://$host$request_uri;`. Port 443 MUST enable `ssl_protocols TLSv1.2 TLSv1.3;` and disable `ssl_session_tickets`. | Static config & unit test |
| INV-4 | `client_max_body_size 5m;` MUST be enforced in Nginx. | Static config & unit test |
| INV-5 | `/actuator/`, `/swagger-ui/`, and `/v3/api-docs` MUST enforce `allow 127.0.0.1; allow ::1; allow 172.16.0.0/12; deny all;`. | Static config & unit test |
| INV-6 | Two `limit_req_zone` buckets MUST exist: strict zone (`swift_strict`, `10r/m`) applied to `/api/v1/auth`, `/api/v1/staff/kiosk-auth`, `/api/v1/analytics/`; standard zone (`swift_api_standard`, `30r/s`) applied to general API routes. `limit_req_status 429;` MUST be configured. | Static config & unit test |
| INV-7 | Zero `location` blocks in the HTTPS `server` block may declare `add_header` directives that would wipe out inherited `server`-level security headers. | Static config & unit test |
| INV-8 | `next.config.ts` MUST delegate header construction to a pure, unit-tested module (`lib/security/security-headers.ts`) that emits matching headers for `/:path*`, excludes `'unsafe-eval'` from production CSP, includes HSTS in production only, and sets `poweredByHeader: false`. | Unit test |
| INV-9 | `Permissions-Policy` MUST allow `camera=(self)` so `/scanner` (`html5-qrcode`) remains functional while disabling `microphone`, `geolocation`, `payment`, `usb`, `magnetometer`, `gyroscope`, `accelerometer`, and `browsing-topics`. | Unit test |

---

## 5. Out of Scope

- Provisioning/rotating real CA-signed TLS certificates (e.g., Let's Encrypt / ACME automation) — handled by deployment infrastructure; this feature configures the cert mount contract (`NGINX_TLS_CERT_DIR`) and Nginx TLS directives.
- Nonce-based CSP refactoring of `ThemeScript` or third-party Next.js hydration scripts — tracked separately if stricter script-src nonces are later mandated.
- Application-layer brute-force lockout & CSRF protection (already delivered in `SIAA-141`).
