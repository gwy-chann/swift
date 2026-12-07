# Implementation Plan: Harden Nginx Strangler Gateway & Next.js HTTP Security Headers

**Feature**: `143-harden-nginx-gateway-nextjs-security-headers` (`SIAA-143` / `[SEC-07]`)
**Branch**: `feat/SIAA-143-harden-nginx-gateway-security-headers`

---

## 1. Architecture & Boundary Mapping

| Layer | File | Responsibility |
| --- | --- | --- |
| Security Domain Library | `lib/security/security-headers.ts` | Pure functions building CSP, Permissions-Policy, HSTS, and Next.js `headers()` rules + `GATEWAY_SECURITY_MANIFEST` contract. |
| Next.js Edge Config | `next.config.ts` | Wires `poweredByHeader: false` and `async headers()` returning `buildNextRouteHeaders(process.env)`. |
| Nginx Perimeter Gateway | `gateway/nginx-strangler-gateway.conf` | Port 80 → 443 301 redirect; TLS 1.2/1.3 termination; `server_tokens off`; `client_max_body_size 5m`; `limit_req_zone` strict & standard buckets with HTTP 429; internal CIDR ACLs on `/actuator/`, `/swagger-ui/`, `/v3/api-docs`; server-level security headers with `always`; upstream header hiding & removal of leaked `X-Swift-Canary-Stage` / `X-Swift-Fallback` response headers. |
| Gateway Ops Scripts | `gateway/set-canary-stage.ps1`, `gateway/set-canary-stage.sh` | Update internal `$swift_canary_stage` map variable instead of emitting public `X-Swift-Canary-Stage` response headers. |
| Production Orchestration | `docker-compose.prod.yml`, `.env.example` | Mount `${NGINX_TLS_CERT_DIR}:/etc/nginx/certs:ro` on `strangler-gateway` and document env var. |
| Automated Verification | `lib/security/__tests__/gateway-security-headers.test.ts` | Comprehensive TDD unit & static-config verification suite covering all 9 invariants (`INV-1`..`INV-9`). |

---

## 2. Test-Driven Development Strategy

1. **Red**: Create `lib/security/__tests__/gateway-security-headers.test.ts` testing:
   - `buildContentSecurityPolicy` (production vs development, Supabase origin + WS derivation, no `'unsafe-eval'` in prod, `frame-ancestors 'none'`, `object-src 'none'`).
   - `buildPermissionsPolicy` (`camera=(self)` allowed; microphone/geolocation/payment/usb/sensors denied).
   - `buildNextSecurityHeaders` & `buildNextRouteHeaders` (HSTS present in prod, omitted in dev; all required headers present on `/:path*`).
   - `next.config.ts` static verification (`poweredByHeader: false`, `headers()` wired to `buildNextRouteHeaders`).
   - `gateway/nginx-strangler-gateway.conf` static verification:
     - `server_tokens off;` and `client_max_body_size 5m;`
     - Port 80 `return 301 https://$host$request_uri;`
     - Port 443 `listen 443 ssl;`, `ssl_protocols TLSv1.2 TLSv1.3;` (no TLSv1/TLSv1.1/SSLv3), `ssl_session_tickets off;`
     - `limit_req_status 429;`, `swift_strict` zone applied to `/api/v1/auth`, `/api/v1/staff/kiosk-auth`, `/api/v1/analytics/`, `swift_api_standard` zone applied to general API locations
     - `/actuator/`, `/swagger-ui/`, `/v3/api-docs` restricted to `127.0.0.1`, `::1`, `172.16.0.0/12`, `deny all;`
     - All 6 security headers emitted with `always` in HTTPS `server` block and zero `add_header` inside `location` blocks
     - Zero `add_header X-Swift-Canary-Stage` or `add_header X-Swift-Fallback` response headers
     - `proxy_hide_header X-Powered-By;` and `proxy_hide_header Server;`
   - `docker-compose.prod.yml` mounts `NGINX_TLS_CERT_DIR` to `/etc/nginx/certs:ro`.
2. **Green**: Implement `lib/security/security-headers.ts`, update `next.config.ts`, harden `gateway/nginx-strangler-gateway.conf`, update canary scripts, and update `docker-compose.prod.yml` + `.env.example`.
3. **Refactor & Verify**: Run `npm test`, `npx tsc --noEmit`, `npm run lint`, and `graphify . --update`.

---

## 3. Atomic Commit Plan

1. `docs(specs): [SIAA-143] add SpecKit artifacts for Nginx gateway and Next.js security headers`
2. `feat(security): [SIAA-143] add security header policy builder and TDD verification suite`
3. `feat(gateway): [SIAA-143] harden Nginx TLS, rate limiting, internal ACLs, and Next.js headers`
4. `docs(specs): [SIAA-143] mark implementation tasks complete and sync knowledge graph`
