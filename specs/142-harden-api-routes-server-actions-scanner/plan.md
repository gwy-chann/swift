# Implementation Plan: SIAA-142

## 1. Architecture Overview

This feature hardens the Next.js API boundary, Server Action boundary, `next.config.ts` CSRF origin policy, and POS Realtime scanner pairing flow across four cohesive modules:

1. **Origin Configuration Guard (`lib/security/origin-config.ts` + `next.config.ts`)**:
   - Strictly gates dev tunnel origins (`*.ngrok-free.dev`, `*.ngrok-free.app`, `*.trycloudflare.com`, `localhost:3000`) to `NODE_ENV === 'development'`.
   - In production/test, sources `experimental.serverActions.allowedOrigins` solely from `SWIFT_SERVER_ACTION_ALLOWED_ORIGINS`, filtering out any wildcard tunnel domains or `*`.
2. **HMAC-Signed Scanner Pairing Tokens & Bounded Channel Registry (`lib/security/scanner-token.ts` + `lib/pos/scanner-channel-registry.ts`)**:
   - Mints & verifies short-lived HMAC-SHA256 pairing tokens bound to `(sessionKey, terminalId, exp)` using constant-time `timingSafeEqual`.
   - Enforces `MAX_ACTIVE_CHANNELS = 50` and `CHANNEL_IDLE_TTL_MS = 15m` with automatic eviction & unsubscribe cleanup.
   - Adds `POST /api/pos/scanner/session` (authenticated Admin/Staff) to mint signed pairing sessions for POS terminals.
   - Updates `POST /api/pos/scanner/event` and `GET /api/pos/scanner/stream` to require valid signed tokens before any hub emission or Realtime channel allocation, returning `401 Unauthorized` otherwise.
   - Wires `app/admin/pos/page.tsx`, `app/staff/pos/page.tsx`, `lib/hooks/use-pos-scanner-channel.ts`, and `app/staff/pos/scanner/page.tsx` to carry the signed pairing token end-to-end.
3. **Centralized API/Action Guard & Error Sanitizer (`lib/security/api-guard.ts`)**:
   - `requireApiSession()` for API route handlers (401/403).
   - `requireActionSession()` for Server Actions (fail-closed in prod/dev, injectable resolver for security tests).
   - `createSanitizedErrorResponse()` and `sanitizeActionError()` for structured server-side JSON logging with generic error codes and zero raw `err.message` leakage.
4. **API Route & Server Action Hardening**:
   - `app/api/v1/analytics/work-orders/[id]/status/route.ts` (delegating to testable `lib/workshop/work-order-status-route.ts`): session + role check, Zod param/body validation, sanitized 500 errors.
   - `app/api/auth/force-logout/route.ts`: Zod allowlist for `notice` parameter.
   - `app/api/auth/session-status/route.ts`: sanitized error boundary.
   - `lib/actions/motomatcher-actions.ts`, `lib/admin/*-actions.ts`, `lib/analytics/actions.ts`, `lib/analytics/export.ts`, `lib/pos/actions.ts`, `lib/pos/transaction-actions.ts`, `lib/repairs/repairs-actions.ts`, `lib/workshop/workshop-server-actions.ts`, `lib/motomatcher/actions.ts`: explicit session/role guards, Zod validation where missing, and sanitized error handling.

## 2. Test Plan (TDD)

Write comprehensive unit/integration tests in `lib/security/__tests__/api-route-and-scanner-hardening.test.ts` covering:
- **Origin Guard**: dev vs prod vs test environments, wildcard tunnel rejection in prod, explicit `SWIFT_SERVER_ACTION_ALLOWED_ORIGINS` parsing.
- **HMAC Pairing Token**: mint + verify success, tampered signature rejection, wrong `sessionKey` rejection, expired token rejection, malformed token rejection, prod fail-closed when secret missing.
- **Channel Registry**: reuse within TTL, idle TTL eviction + unsubscribe callback, LRU eviction at `maxChannels` cap.
- **Scanner Event & Stream Handlers**: 401 when token missing/invalid/mismatched with ZERO `scannerHub.emit` and ZERO channel allocations; 200 when valid token + valid Zod payload; 400 on invalid event name; 500 sanitized error without raw `err.message`.
- **Scanner Session Mint Handler**: 401 unauthenticated, 200 authenticated Admin/Staff returning signed `pairingToken` and `pairingUrl` containing `token=`.
- **Work Order Status PATCH Handler**: 401 unauthenticated, 403 unauthorized role (e.g. cashier), 400 invalid ID/body, 200 authorized admin/mechanic, 500 sanitized error without raw `err.message`.
- **Server Action Guards & Error Sanitization**: `requireActionSession` fail-closed in prod/strict-test, role enforcement, `motomatcher-actions` Zod validation & auth, `sanitizeActionError` hiding raw DB errors.
