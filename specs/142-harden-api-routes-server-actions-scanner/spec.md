# Feature Specification: Harden Next.js API Routes, Server Actions & Realtime Scanner Session Authorization

**Feature Branch**: `feat/SIAA-142-harden-api-routes-server-actions-scanner`
**Jira Ticket**: [SIAA-142](https://the-three-devsketeers.atlassian.net/browse/SIAA-142) (`[SEC-06]`)
**Parent Epic**: [SIAA-136](https://the-three-devsketeers.atlassian.net/browse/SIAA-136) — Application, Database & Infrastructure Security Hardening (Zero-Exfiltration Defense-in-Depth)
**Created**: 2026-12-08
**Status**: Active

---

## 1. User Story

**As a** Store Administrator & POS Cashier,
**I want to** harden all Next.js API routes, Server Actions, and POS mobile scanner endpoints with strict authentication, origin checks, input validation, and sanitized errors,
**so that** external actors cannot inject fake barcode scans into live POS terminals, bypass Server Action CSRF checks via tunnel domains, or exhaust server memory.

---

## 2. Background & Audit Findings

Security audit of the Next.js application (`swift/`) surfaced three high-severity attack vectors:

1. **Unauthenticated POS Scanner Injection & Memory DoS**:
   - `app/api/pos/scanner/event/route.ts` invokes `createAdminClient()` (`service_role`) with zero authentication or pairing-token verification, allowing any external caller who knows or guesses a `sessionKey` to inject fake `BARCODE_SCANNED` or `CLIENT_JOINED` events into live POS terminals.
   - `app/api/pos/scanner/event/route.ts` caches Supabase Realtime channels in an unbounded in-memory `Map` (`activeChannels`), allowing an attacker to exhaust server memory and Realtime sockets via arbitrary `sessionKey` flooding.
   - `app/api/pos/scanner/stream/route.ts` opens an SSE stream for any `sessionKey` without verifying a signed pairing token.
2. **Unconditional Wildcard Tunnel Origins in Production**:
   - `next.config.ts` unconditionally whitelists `sprint-bagged-quickly.ngrok-free.dev`, `*.ngrok-free.dev`, `*.ngrok-free.app`, and `*.trycloudflare.com` in `experimental.serverActions.allowedOrigins` and `allowedDevOrigins`, enabling cross-origin Server Action CSRF bypasses from attacker-controlled tunnel subdomains in production.
3. **Missing Authorization, Validation & Raw Error Leakage**:
   - `app/api/v1/analytics/work-orders/[id]/status/route.ts` lacks session/role verification and leaks raw `err.message` in HTTP 500 responses.
   - `app/api/pos/scanner/event/route.ts` leaks raw `err.message` in HTTP 500 responses.
   - `app/api/auth/force-logout/route.ts` reflects unvalidated `notice` query parameters into redirect targets.
   - Server Actions across `lib/actions/**` and `lib/**` lack uniform session + role checks, Zod payload validation, and sanitized error responses.

---

## 3. Acceptance Criteria (Gherkin)

### Scenario 1: Unauthenticated barcode scanner event injection is rejected
- **Given** an attacker knows or guesses a POS scanner `sessionKey` without a valid signed pairing token,
- **When** they `POST` to `/api/pos/scanner/event` or connect via `GET` to `/api/pos/scanner/stream`,
- **Then** the route rejects the request with HTTP `401 Unauthorized` and does not emit events to `scannerHub` or allocate a Supabase Realtime channel.

### Scenario 2: Wildcard tunnel origins are disabled outside local development
- **Given** the Next.js app runs with `NODE_ENV=production`,
- **When** `next.config.ts` resolves `experimental.serverActions.allowedOrigins` and a cross-origin Server Action request arrives with an `Origin` header matching `*.ngrok-free.dev` or `*.trycloudflare.com`,
- **Then** wildcard tunnel origins are absent from `allowedOrigins` and Next.js rejects the Server Action with HTTP `403 Forbidden`.

### Scenario 3: Bounded Realtime channel registry prevents memory DoS
- **Given** authenticated scanner sessions broadcast events through `/api/pos/scanner/event`,
- **When** idle channels exceed the configured TTL or active channels exceed `MAX_ACTIVE_CHANNELS`,
- **Then** expired or least-recently-used channels are evicted and unsubscribed so in-memory channel count never exceeds the configured cap.

### Scenario 4: Authenticated API routes & Server Actions enforce RBAC, Zod validation, and sanitized errors
- **Given** an unauthenticated caller or a caller without the required role invokes `PATCH /api/v1/analytics/work-orders/[id]/status`, `POST /api/pos/scanner/session`, or protected Server Actions,
- **When** the request is processed,
- **Then** unauthenticated callers receive `401 Unauthorized`, unauthorized roles receive `403 Forbidden`, invalid payloads receive `400 Bad Request` via Zod validation, and unexpected server failures return generic error codes without leaking raw `err.message` or stack traces.

---

## 4. Business & Security Invariants

1. **Zero Service-Role Exposure on Unauthenticated Scanner Requests**: `createAdminClient()` MUST NEVER be called in `/api/pos/scanner/event` unless the HMAC-SHA256 pairing token is cryptographically verified, unexpired, and bound to the exact `sessionKey`.
2. **Constant-Time Signature Verification**: Pairing token HMAC verification MUST use `crypto.timingSafeEqual` to prevent timing side-channels.
3. **Fail-Closed Origin Policy**: In `NODE_ENV !== 'development'`, wildcard tunnel origins (`*.ngrok-free.dev`, `*.ngrok-free.app`, `*.trycloudflare.com`, `*`) are strictly forbidden even if accidentally placed in environment variables.
4. **No Raw Internal Errors in Client Responses**: API routes and hardened Server Actions MUST log structured diagnostics server-side and return only generic error codes/messages to callers.
5. **Backward Compatibility for Legitimate POS Pairing**: Authenticated POS terminals (`/admin/pos`, `/staff/pos`) mint signed pairing sessions via `POST /api/pos/scanner/session`, embed the signed token in the QR `pairingUrl`, and seamlessly authenticate both desktop SSE streams and mobile companion event posts.
