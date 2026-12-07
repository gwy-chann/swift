# Implementation Tasks: SIAA-142

## Phase 1: Core Security Primitives (TDD Red -> Green)
- [x] **T1**: Create `lib/security/origin-config.ts` with `resolveServerActionAllowedOrigins` and `resolveAllowedDevOrigins`, gating tunnel wildcards strictly to `NODE_ENV === 'development'`.
- [x] **T2**: Update `next.config.ts` and `.env.example` to use `lib/security/origin-config.ts` and document `SWIFT_SERVER_ACTION_ALLOWED_ORIGINS` and `SCANNER_TOKEN_SECRET`.
- [x] **T3**: Create `lib/security/scanner-token.ts` for HMAC-SHA256 short-lived pairing token minting and constant-time verification.
- [x] **T4**: Create `lib/pos/scanner-channel-registry.ts` with idle TTL eviction and `MAX_ACTIVE_CHANNELS` cap + unsubscribe cleanup.
- [x] **T5**: Create `lib/security/api-guard.ts` with `requireApiSession`, `requireActionSession`, `createSanitizedErrorResponse`, and `sanitizeActionError`.

## Phase 2: API Route Hardening
- [x] **T6**: Create `lib/pos/scanner-route-handlers.ts` and `app/api/pos/scanner/session/route.ts`, and harden `app/api/pos/scanner/event/route.ts` and `app/api/pos/scanner/stream/route.ts` with HMAC pairing token auth, Zod validation, bounded channel registry, and sanitized errors.
- [x] **T7**: Create `lib/workshop/work-order-status-route.ts` and harden `app/api/v1/analytics/work-orders/[id]/status/route.ts` with session + role auth, Zod validation, and sanitized errors.
- [x] **T8**: Harden `app/api/auth/force-logout/route.ts` (allowlisted `notice`) and `app/api/auth/session-status/route.ts` (sanitized error boundary).

## Phase 3: POS Scanner Client Wiring
- [x] **T9**: Update `specs/111-pos-terminal-qr-session-pairing/contracts/pos-scanner-channel.contract.ts`, `lib/pos/scanner-session.ts`, `lib/hooks/use-pos-scanner-channel.ts`, `app/admin/pos/page.tsx`, `app/staff/pos/page.tsx`, and `app/staff/pos/scanner/page.tsx` to mint and pass signed pairing tokens end-to-end.

## Phase 4: Server Actions Hardening
- [x] **T10**: Harden `lib/actions/motomatcher-actions.ts` with `requireActionSession` and Zod validation.
- [x] **T11**: Harden `lib/admin/pnl-actions.ts`, `lib/admin/pricing-actions.ts`, `lib/admin/attendance-actions.ts`, `lib/admin/product-actions.ts`, `lib/admin/service-actions.ts`, and `lib/admin/user-actions.ts` with explicit session/role guards and sanitized error responses.
- [x] **T12**: Harden `lib/analytics/actions.ts`, `lib/analytics/export.ts`, `lib/pos/actions.ts`, `lib/pos/transaction-actions.ts`, `lib/repairs/repairs-actions.ts`, and `lib/workshop/workshop-server-actions.ts` with explicit session/role guards, Zod validation, and sanitized error responses.

## Phase 5: Tests, Verification & Delivery
- [x] **T13**: Write comprehensive test suite `lib/security/__tests__/api-route-and-scanner-hardening.test.ts` verifying all scenarios and edge cases.
- [x] **T14**: Run `npx tsc --noEmit`, targeted ESLint, and security/regression tests.
- [x] **T15**: Commit atomically by architectural layer, push branch, open PR, and prune worktree.
