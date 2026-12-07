# Requirements Quality Checklist: SIAA-142

## Completeness & Traceability
- [x] Every Jira acceptance criterion (Scenario 1 & Scenario 2) maps directly to verifiable implementation and automated tests.
- [x] All 3 items in Jira Technical Scope are covered:
  1. HMAC-signed short-lived pairing tokens on `/api/pos/scanner/event` and `/api/pos/scanner/stream` + TTL eviction and max-channel cap on `activeChannels`.
  2. `ALLOWED_PROXY_ORIGINS` gated strictly to `NODE_ENV === 'development'` in `next.config.ts` with explicit production env var `SWIFT_SERVER_ACTION_ALLOWED_ORIGINS`.
  3. Explicit session + role verification, Zod payload validation, and sanitized error responses across `app/api/**` routes and Server Actions.

## Security & Defense-in-Depth
- [x] `POST /api/pos/scanner/event` verifies HMAC pairing token BEFORE calling `scannerHub.emit` or `createAdminClient()`.
- [x] `GET /api/pos/scanner/stream` verifies HMAC pairing token BEFORE subscribing to `scannerHub` or opening an SSE stream.
- [x] `POST /api/pos/scanner/session` requires an authenticated active Admin/Staff session to mint pairing tokens.
- [x] Token verification uses `crypto.timingSafeEqual` and validates `exp`, `iat`, and `sessionKey` binding.
- [x] Production `serverActions.allowedOrigins` never contains `*.ngrok-free.dev`, `*.ngrok-free.app`, `*.trycloudflare.com`, or `*`.
- [x] `PATCH /api/v1/analytics/work-orders/[id]/status` enforces session + role check, Zod body/param validation, and never returns raw `err.message`.
- [x] No hardcoded secrets, no client-exposed server secrets (`import 'server-only'` on server-only security modules).

## Design Tokens & UI Integrity
- [x] Any UI updates in `app/staff/pos/scanner/page.tsx`, `app/admin/pos/page.tsx`, or `app/staff/pos/page.tsx` strictly use existing SWIFT Tailwind v4 design tokens (zero hardcoded hex/rgb values).
- [x] Pairing flow UX remains intact for authenticated cashiers/admins, with clear error feedback if a scanner pairing token is missing or expired.

## Verification & Quality Gates
- [x] `npx tsc --noEmit` passes with zero errors.
- [x] `npm run lint` passes with zero errors.
- [x] `npm test` passes all existing + new SIAA-142 security tests.
- [x] Atomic commits strictly follow `<type>(<scope>): [SIAA-142] <description>`.
