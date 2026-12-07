# Verification Quickstart: SIAA-143 ([SEC-07])

## 1. Automated Unit & Config Verification

Run inside the repository (or worktree):

```bash
npm test
npx tsc --noEmit
npm run lint
```

To run only the `SIAA-143` test suite:

```bash
node --import=./scripts/register-server-only-test-hook.mjs --env-file=.env.test --experimental-strip-types --test lib/security/__tests__/gateway-security-headers.test.ts
```

## 2. Optional Nginx Syntax Validation (Requires Docker)

If Docker is running locally, validate `gateway/nginx-strangler-gateway.conf` syntax with a temporary self-signed cert:

```bash
mkdir -p .tmp-certs
openssl req -x509 -nodes -days 1 -newkey rsa:2048 \
  -keyout .tmp-certs/server.key \
  -out .tmp-certs/server.crt \
  -subj "/CN=localhost"

docker run --rm \
  -v "$(pwd)/gateway/nginx-strangler-gateway.conf:/etc/nginx/nginx.conf:ro" \
  -v "$(pwd)/.tmp-certs:/etc/nginx/certs:ro" \
  nginx:1.27-alpine nginx -t
```

## 3. Manual Header & Perimeter Walkthrough

1. **HTTP → HTTPS Redirect**:
   `curl -I http://localhost/` → Expect `301 Moved Permanently` with `Location: https://localhost/`.
2. **Security Headers & Suppressed Banners**:
   `curl -kI https://localhost/` → Expect `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`. Confirm `Server` contains no version number and `X-Powered-By`, `X-Swift-Canary-Stage`, `X-Swift-Fallback` are absent.
3. **Internal-Only Actuator & Swagger ACL**:
   From a non-internal IP, `curl -kI https://pos.swiftparts.local/actuator/prometheus` and `/swagger-ui/` → Expect `403 Forbidden`.
4. **Rate Limiting**:
   Send > 5 rapid bursts to `https://localhost/api/v1/auth/login` → Expect `429 Too Many Requests`.
