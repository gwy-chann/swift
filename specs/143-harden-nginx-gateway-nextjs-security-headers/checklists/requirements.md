# Requirements Quality Checklist: SIAA-143 ([SEC-07])

**Feature**: `143-harden-nginx-gateway-nextjs-security-headers`
**Jira Ticket**: `SIAA-143`

## Completeness & Traceability
- [x] User story follows Mike Cohn format and maps directly to `SIAA-143`.
- [x] Both Gherkin acceptance criteria from `SIAA-143` are preserved and expanded into testable scenarios.
- [x] All 4 technical scope bullet points from `SIAA-143` have explicit invariants (`INV-1` through `INV-9`).

## Security & Defense-in-Depth Quality
- [x] TLS 1.2/1.3 only (`TLSv1.2 TLSv1.3`); legacy TLS 1.0/1.1 and SSLv3 explicitly excluded.
- [x] HTTP port 80 enforces permanent `301` redirect to `https://$host$request_uri`.
- [x] `server_tokens off` and `proxy_hide_header` suppress Nginx/upstream version banners.
- [x] `X-Swift-Canary-Stage` and `X-Swift-Fallback` response headers are suppressed in production while keeping internal access-log telemetry.
- [x] `client_max_body_size 5m;` enforced to mitigate large payload DoS.
- [x] `/actuator/`, `/swagger-ui/`, and `/v3/api-docs` restricted strictly to internal CIDRs (`127.0.0.1`, `::1`, `172.16.0.0/12`) with `deny all;`.
- [x] `limit_req_status 429;` configured with strict zone (`swift_strict`) for `/api/v1/auth`, `/api/v1/staff/kiosk-auth`, `/api/v1/analytics/` and standard zone (`swift_api_standard`) for general `/api/v1/*` routes.
- [x] Zero `location`-level `add_header` overrides inside HTTPS `server` block (preventing silent Nginx header inheritance loss).
- [x] `next.config.ts` emits matching security headers via `headers()` and disables `X-Powered-By` via `poweredByHeader: false`.
- [x] Production CSP omits `'unsafe-eval'` and includes `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- [x] `Permissions-Policy` permits `camera=(self)` for `/scanner` (`html5-qrcode`) while blocking microphone, geolocation, payment, USB, and motion sensors.
- [x] `docker-compose.prod.yml` mounts `NGINX_TLS_CERT_DIR` read-only into `/etc/nginx/certs` for port 443 TLS termination.

## Compatibility & Accessibility
- [x] No UI components or SWIFT design tokens are altered (zero hardcoded hex/rgb values introduced).
- [x] Local Next.js HTTP dev server is not broken by HSTS (`Strict-Transport-Security` emitted only when `NODE_ENV === 'production'`).
- [x] Canary stage switching scripts (`set-canary-stage.ps1`, `set-canary-stage.sh`) remain compatible with the hardened Nginx config.
