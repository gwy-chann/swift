# Implementation Tasks: SIAA-143 ([SEC-07])

**Feature**: `143-harden-nginx-gateway-nextjs-security-headers`
**Branch**: `feat/SIAA-143-harden-nginx-gateway-security-headers`

---

## Phase 1: Security Policy Domain & TDD Suite (Red → Green)

- [x] **T001** Create `lib/security/security-headers.ts` implementing:
  - `GATEWAY_SECURITY_MANIFEST` (Nginx TLS, body limit, rate limit zones, internal CIDRs, restricted routes, required/suppressed headers)
  - `buildContentSecurityPolicy(env)` (strict production CSP without `'unsafe-eval'`, Supabase HTTP + WS origin derivation, `frame-ancestors 'none'`, `object-src 'none'`, `upgrade-insecure-requests` in production)
  - `buildPermissionsPolicy()` (`camera=(self)` allowed; microphone, geolocation, payment, USB, sensors, browsing-topics disabled)
  - `buildNextSecurityHeaders(env)` and `buildNextRouteHeaders(env)` (HSTS in production only, matching all 6 security headers on `/:path*`)
- [x] **T002** Create TDD verification suite `lib/security/__tests__/gateway-security-headers.test.ts` validating `INV-1` through `INV-9` across `lib/security/security-headers.ts`, `next.config.ts`, `gateway/nginx-strangler-gateway.conf`, and `docker-compose.prod.yml`.

## Phase 2: Next.js & Nginx Perimeter Hardening

- [x] **T003** Update `next.config.ts` to set `poweredByHeader: false` and export `async headers()` returning `buildNextRouteHeaders(process.env)`.
- [x] **T004** Harden `gateway/nginx-strangler-gateway.conf`:
  - `server_tokens off;` and `client_max_body_size 5m;`
  - `limit_req_status 429;`, `limit_req_log_level warn;`, `swift_strict` (`10r/m`) and `swift_api_standard` (`30r/s`) zones
  - Port 80 HTTP → HTTPS `301` redirect (`return 301 https://$host$request_uri;`)
  - Port 443 TLS 1.2/1.3 listener (`ssl_protocols TLSv1.2 TLSv1.3;`, strong ciphers, `ssl_session_tickets off;`, cert/key paths)
  - Internal-only CIDR ACLs (`allow 127.0.0.1; allow ::1; allow 172.16.0.0/12; deny all;`) on `/actuator/`, `/swagger-ui/`, and `/v3/api-docs`
  - Explicit strict rate-limited locations for `/api/v1/auth`, `/api/v1/staff/kiosk-auth`, `/api/v1/analytics/`, and standard rate limiting on all general `/api/v1/*` locations
  - Server-level `add_header ... always;` for HSTS, CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` with zero location-level `add_header` overrides
  - Remove public `X-Swift-Canary-Stage` and `X-Swift-Fallback` response headers (track canary stage internally via Nginx `map` variable for access logging)
  - Hide upstream banners & prevent header duplication via `proxy_hide_header`
- [x] **T005** Update `gateway/set-canary-stage.ps1` and `gateway/set-canary-stage.sh` to update the internal `$swift_canary_stage` map value rather than emitting a public `X-Swift-Canary-Stage` header.
- [x] **T006** Update `docker-compose.prod.yml` to mount `${NGINX_TLS_CERT_DIR:?NGINX_TLS_CERT_DIR must point to server.crt and server.key}:/etc/nginx/certs:ro` into `strangler-gateway`, and document `NGINX_TLS_CERT_DIR` in `.env.example`.

## Phase 3: Verification, Convergence & Delivery

- [x] **T007** Run `npm test`, `npx tsc --noEmit`, and `npm run lint` inside `.worktrees/SIAA-143` and confirm 100% pass.
- [x] **T008** Run `graphify . --update` to sync the knowledge graph.
- [x] **T009** Mark tasks complete, create atomic commits with `[SIAA-143]` traceability, push branch, open PR via `gh pr create`, and remove/prune `.worktrees/SIAA-143`.
