# Architecture Research: Nginx Strangler Gateway & Next.js Security Headers

**Feature**: `143-harden-nginx-gateway-nextjs-security-headers` (`SIAA-143` / `[SEC-07]`)
**Date**: 2026-12-08

---

## 1. Current State Inspection

### 1.1 Nginx Strangler Gateway (`gateway/nginx-strangler-gateway.conf`)
- Runs on `nginx:1.27-alpine` in `docker-compose.yml` and `docker-compose.prod.yml`.
- Currently listens only on `listen 80;` with no TLS termination or HTTPS redirect.
- Missing `server_tokens off;`, `client_max_body_size`, and `limit_req_zone`.
- Emits `add_header X-Swift-Canary-Stage "STAGE_100" always;` at `server` level and `add_header X-Swift-Fallback "true" always;` + `add_header X-Swift-Canary-Stage "FALLBACK" always;` in `@fallback_to_nextjs`.
- Proxies `/actuator/` openly with no CIDR restriction; does not explicitly restrict `/swagger-ui/` or `/v3/api-docs`.
- Missing explicit `location` blocks for `/api/v1/auth` and `/api/v1/staff/kiosk-auth` (both currently fall through to `/` or `/api/v1/staff/`).
- Canary shifting scripts (`gateway/set-canary-stage.ps1` and `gateway/set-canary-stage.sh`) perform regex replacement on `X-Swift-Canary-Stage "STAGE_\d+"` and `upstream canary_pool { ... }`.

### 1.2 Next.js Configuration (`next.config.ts`)
- Next.js `16.3.8` with React `19.2.8` and Tailwind CSS `v4`.
- Currently configures `serverExternalPackages`, `turbopack.root`, `allowedDevOrigins`, and `experimental.serverActions.allowedOrigins` via `lib/security/origin-config.ts`.
- Does not define `headers()` or `poweredByHeader: false`.

### 1.3 Application Runtime Requirements Affecting CSP & Permissions-Policy
- **Zero-Flicker Theme Script (`components/theme-script.tsx`)**: Injects an inline `<script id="swift-theme-init">` via `useServerInsertedHTML` to apply `.dark` class before hydration. Requires `'unsafe-inline'` in `script-src` (until a future nonce middleware refactor).
- **Next.js Fonts (`app/layout.tsx`)**: Uses `next/font/google` (`Inter`), which self-hosts font files under `'self'`.
- **Tailwind CSS v4 & inline styles**: Requires `'unsafe-inline'` in `style-src`.
- **POS Mobile Companion Scanner (`components/pos/scanner/mobile-camera-scanner.tsx`)**: Uses `html5-qrcode`, which accesses `navigator.mediaDevices.getUserMedia` (camera stream) and `blob:` media/image URLs. Requires `camera=(self)` in `Permissions-Policy` and `media-src 'self' blob:` in CSP.
- **QR Code Generation (`qrcode`)**: Generates `data:image/png;base64,...` URIs, requiring `img-src 'self' data: blob:`.
- **Supabase Client & Realtime**: Connects over HTTPS/HTTP and WSS/WS to `NEXT_PUBLIC_SUPABASE_URL` (e.g., `https://<project>.supabase.co` or `http://127.0.0.1:54421` in local dev). CSP `connect-src` must include `'self'` plus the configured Supabase origin and its WebSocket protocol counterpart (`ws:` / `wss:`).
- **Development Mode (`next dev`)**: Turbopack / React Fast Refresh requires `'unsafe-eval'` in `script-src` during development ONLY. Production (`NODE_ENV === 'production'`) MUST NOT include `'unsafe-eval'`.

---

## 2. Key Architectural Decisions

### Decision 1: Single Source of Truth for Security Header Policies (`lib/security/security-headers.ts`)
- Follow the pattern established by `lib/security/origin-config.ts` (`SIAA-142`) and `lib/security/database-guard.ts` (`SIAA-138`).
- Create `lib/security/security-headers.ts` exporting:
  - `buildContentSecurityPolicy(env)` — builds deterministic CSP string (omitting `'unsafe-eval'` in production, adding `upgrade-insecure-requests` in production, deriving Supabase HTTP + WS origins from `NEXT_PUBLIC_SUPABASE_URL`).
  - `buildPermissionsPolicy()` — returns canonical `Permissions-Policy` string with `camera=(self)` and all other sensitive sensors/APIs disabled.
  - `buildNextSecurityHeaders(env)` — returns `Array<{ key: string; value: string }>` for `next.config.ts` `headers()`.
  - `GATEWAY_SECURITY_MANIFEST` — declarative contract used by automated unit tests to verify `gateway/nginx-strangler-gateway.conf`, `docker-compose.prod.yml`, and `next.config.ts` stay in lockstep.

### Decision 2: Nginx `add_header` Inheritance Safety
- **Nginx Pitfall**: In Nginx, declaring ANY `add_header` inside a `location` block silently drops ALL `add_header` directives declared in the enclosing `server` block.
- **Solution**:
  - Declare all 6 security headers once at the HTTPS `server` block level with the `always` parameter (so 403, 404, 429, and 5xx error responses also carry security headers).
  - Remove `add_header X-Swift-Canary-Stage` and `add_header X-Swift-Fallback` from the `server` block and `@fallback_to_nextjs` location block (which also directly satisfies Acceptance Criterion 1: hiding internal canary headers in production).
  - Track canary stage in an Nginx `map` variable (`$swift_canary_stage`) for internal `access_log` telemetry (`canary=$swift_canary_stage`), and update `gateway/set-canary-stage.ps1` / `set-canary-stage.sh` to update the `map` value instead of an HTTP response header.

### Decision 3: Nginx Rate Limiting Zones & Status Code
- Define in `http {}`:
  - `limit_req_status 429;` (Nginx defaults to `503` if omitted — explicitly setting `429` is mandatory for Scenario 2).
  - `limit_req_log_level warn;`
  - `limit_req_zone $binary_remote_addr zone=swift_strict:10m rate=10r/m;`
  - `limit_req_zone $binary_remote_addr zone=swift_api_standard:10m rate=30r/s;`
- Apply `limit_req zone=swift_strict burst=5 nodelay;` to:
  - `location /api/v1/auth`
  - `location /api/v1/staff/kiosk-auth`
  - `location /api/v1/analytics/`
- Apply `limit_req zone=swift_api_standard burst=30 nodelay;` to all general migrated `/api/v1/*` routes.

### Decision 4: TLS Termination & Docker Compose Production Cert Mount
- Nginx `server` on port `80` handles only `return 301 https://$host$request_uri;`.
- Nginx `server` on port `443 ssl` enables `http2 on;`, `ssl_protocols TLSv1.2 TLSv1.3;`, Mozilla Intermediate cipher suite, `ssl_prefer_server_ciphers off;`, `ssl_session_cache shared:SSL:10m;`, `ssl_session_timeout 10m;`, `ssl_session_tickets off;`, and reads `/etc/nginx/certs/server.crt` and `/etc/nginx/certs/server.key`.
- `docker-compose.prod.yml` mounts `${NGINX_TLS_CERT_DIR:?NGINX_TLS_CERT_DIR must point to server.crt and server.key}:/etc/nginx/certs:ro` into `strangler-gateway`.
- `gateway/nginx-strangler-gateway.conf` also sets `proxy_hide_header X-Powered-By;` and `proxy_hide_header Server;` so neither Next.js nor Spring Boot can leak server banners through the proxy, and sets `proxy_hide_header Strict-Transport-Security;`, `proxy_hide_header Content-Security-Policy;`, `proxy_hide_header X-Frame-Options;`, `proxy_hide_header X-Content-Type-Options;`, `proxy_hide_header Referrer-Policy;`, `proxy_hide_header Permissions-Policy;` so headers emitted by `next.config.ts` are not duplicated when traffic passes through Nginx!
