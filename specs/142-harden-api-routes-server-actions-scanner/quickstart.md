# Quickstart & Verification Guide: SIAA-142

## 1. Run Security & Regression Test Suite

```bash
cd swift
npm test
```

Run only the SIAA-142 API, Server Action, Origin & Scanner hardening tests:

```bash
node --import=./scripts/register-server-only-test-hook.mjs --env-file=.env.test --experimental-strip-types --test "lib/security/__tests__/api-route-and-scanner-hardening.test.ts"
```

## 2. Typecheck & Lint

```bash
npx tsc --noEmit
npm run lint
```

## 3. Manual Verification Scenarios

### Scenario 1: Unauthenticated Scanner Injection Rejected (401)
1. Send `POST /api/pos/scanner/event` with `{ "sessionKey": "pos-T1-deadbeef-m1abc", "event": "BARCODE_SCANNED", "payload": { "code": "SKU-001" } }` and no token.
2. Verify HTTP `401 Unauthorized` with `{ "success": false, "code": "UNAUTHORIZED", ... }`.
3. Send `GET /api/pos/scanner/stream?sessionKey=pos-T1-deadbeef-m1abc` without a valid `token`.
4. Verify HTTP `401 Unauthorized`.

### Scenario 2: Wildcard Tunnel Origins Disabled in Production
1. Evaluate `resolveServerActionAllowedOrigins({ NODE_ENV: 'production' })`.
2. Confirm `*.ngrok-free.dev`, `*.ngrok-free.app`, `*.trycloudflare.com`, and `sprint-bagged-quickly.ngrok-free.dev` are absent.
3. Confirm `resolveServerActionAllowedOrigins({ NODE_ENV: 'production', SWIFT_SERVER_ACTION_ALLOWED_ORIGINS: 'https://pos.swift.ph,*.trycloudflare.com' })` returns only `['https://pos.swift.ph']`.

### Scenario 3: Work Order Status Route Auth & Sanitized Errors
1. Send `PATCH /api/v1/analytics/work-orders/wo-1/status` without an authenticated session -> verify `401 Unauthorized`.
2. Send with a `cashier` session -> verify `403 Forbidden`.
3. Trigger an internal exception with an `admin` session -> verify `500` returns a generic code (`WORK_ORDER_STATUS_UPDATE_FAILED`) with zero raw `err.message` leakage.
