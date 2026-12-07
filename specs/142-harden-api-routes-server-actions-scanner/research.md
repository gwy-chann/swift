# Research & Architecture Decisions: SIAA-142

## 1. Stack & Runtime Constraints

- **Framework**: Next.js 16.3.8 (App Router, Turbopack, Server Actions)
- **Runtime**: Node.js 20+ (`node:crypto` available for HMAC-SHA256 and `timingSafeEqual`)
- **Validation**: `zod` (already available in workspace and used across `specs/099-*` and `lib/contracts/*`)
- **Auth**: Supabase Auth + SWIFT session guards (`lib/auth/session-guards.ts` `getServerSession()`)
- **Test Runner**: `node --import=./scripts/register-server-only-test-hook.mjs --env-file=.env.test --experimental-strip-types --test --test-concurrency=1 "lib/**/__tests__/*.test.ts"`

---

## 2. Key Architectural Decisions

### Decision 1: Stateless HMAC-SHA256 Pairing Tokens (`lib/security/scanner-token.ts`)
- **Choice**: Compact stateless base64url-encoded payload + HMAC-SHA256 signature (`<payloadB64Url>.<sigB64Url>`), containing `{ sk: sessionKey, tid: terminalId, iat, exp }`.
- **Rationale**:
  - Works seamlessly across multi-instance / serverless Next.js deployments without requiring a shared Redis store.
  - Verifies both authenticity and `sessionKey` binding in O(1) using `crypto.timingSafeEqual`.
  - Default TTL matches shift duration (`DEFAULT_SESSION_TTL_MS` = 8h, configurable per mint, hard ceiling 12h).
- **Secret Sourcing**:
  - Reads `SCANNER_TOKEN_SECRET` (preferred), falling back to an HMAC-derived subkey of `SUPABASE_SERVICE_ROLE_KEY` (`HMAC("swift-scanner-token-v1", serviceRoleKey)`), and in `NODE_ENV !== 'production'` a deterministic local-only fallback if neither is configured.
  - In `NODE_ENV === 'production'`, fails closed (throws `ScannerTokenConfigError`) if neither `SCANNER_TOKEN_SECRET` nor a valid `SUPABASE_SERVICE_ROLE_KEY` is configured.

### Decision 2: Bounded Channel Registry with Idle TTL & LRU Eviction (`lib/pos/scanner-channel-registry.ts`)
- **Choice**: Encapsulate `activeChannels` in a dedicated `ScannerChannelRegistry` class with:
  - `maxChannels = 50` (hard cap on concurrent Realtime channels)
  - `idleTtlMs = 15 * 60 * 1000` (15-minute idle expiration)
  - Eviction sweeps expired channels on every access and evicts the least-recently-used entry when `size >= maxChannels`, invoking `channel.unsubscribe()` / `removeChannel(channel)` safely.
- **Rationale**: Prevents unbounded memory/socket growth while keeping channel reuse fast for active POS terminals.

### Decision 3: Pure Origin Config Resolver (`lib/security/origin-config.ts`)
- **Choice**: Extract `resolveServerActionAllowedOrigins(env)` and `resolveAllowedDevOrigins(env)` into a pure TypeScript module imported by `next.config.ts`.
- **Rationale**:
  - Guarantees `NODE_ENV === 'development'` is the ONLY environment where dev proxy/tunnel origins are allowed.
  - Parses `SWIFT_SERVER_ACTION_ALLOWED_ORIGINS` (comma-separated) in production and strips/rejects any banned tunnel wildcards (`*.ngrok-free.dev`, `*.ngrok-free.app`, `*.trycloudflare.com`, `*`).
  - Easily unit-testable across `development`, `production`, and `test` environments.

### Decision 4: Centralized API & Server Action Security Guard + Error Sanitizer (`lib/security/api-guard.ts`)
- **Choice**:
  - `requireApiSession(options)` for all `app/api/**` routes (always fail-closed; injectable session resolver for deterministic tests).
  - `requireActionSession(options)` for `'use server'` Server Actions (always fail-closed in `production` and `development`; supports explicit test session resolver in `NODE_ENV === 'test'` while remaining compatible with legacy unit tests executing outside a Next.js request context).
  - `createSanitizedErrorResponse()` and `sanitizeActionError()` for structured server-side JSON error logging with generic client-facing error codes and zero raw `err.message` leakage.

### Decision 5: Allowlisted `force-logout` Notice Parameter
- **Choice**: Restrict `/api/auth/force-logout?notice=...` to an explicit Zod enum (`['inactive', 'unauthenticated', 'logged_out', 'session_expired', 'pin_challenge_pending']`), defaulting to `'inactive'`.
- **Rationale**: Prevents open parameter reflection / social engineering phishing banners via crafted logout links.
