# Data Model & Security State Machine: SIAA-141

**Feature**: `141-brute-force-lockout-rate-limiting-csrf` (`[SEC-05]`)

---

## 1. Brute-Force Sliding-Window & Lockout State (In-Memory Bounded Cache)

Stored in Caffeine (`maximumSize = 50_000`, `expireAfterAccess = 2 hours`):

### `AttemptBucket`
| Field | Type | Description |
|-------|------|-------------|
| `failedTimestamps` | `Deque<Instant>` | Timestamps of failed credential attempts within the 15-minute (900s) sliding window |
| `lockedUntil` | `Instant` (nullable) | UTC timestamp until which attempts are blocked (`null` if not locked) |
| `lockoutLevel` | `int` | Consecutive lockout escalation level (0 = none, 1 = 15m, 2 = 30m, 3+ = 60m) |

### Composite Keys
For each credential verification request to endpoint `E` (`AUTH_LOGIN`, `KIOSK_AUTH`, `ADMIN_ELEVATION`):
- **IP Key**: `E + ":ip:" + normalizedClientIp`
- **Account Key** (when identifier is present): `E + ":acct:" + normalizedAccountId` (lowercased email or trimmed `profileId`)

### Lockout State Transitions
1. **Before credential check** (`checkLocked(endpoint, clientIp, accountKey)`):
   - Inspect both IP bucket and Account bucket.
   - If either bucket has `lockedUntil != null && now.isBefore(lockedUntil)`:
     - Compute `retryAfterSeconds = max(1, ceil(Duration.between(now, maxLockedUntil).toMillis() / 1000.0))`.
     - Write `BRUTE_FORCE_LOCKOUT` audit entry to `security_audit_logs`.
     - Throw `RateLimitExceededException(retryAfterSeconds, endpoint, lockoutKeyType, failedAttempts, lockoutLevel)`.
   - Otherwise, if a bucket has `failedTimestamps` (pruned to `now - 15m`) with `size >= 5`:
     - Increment `lockoutLevel` (capped at 3: 15m → 30m → 60m).
     - Set `lockedUntil = now + durationForLevel(lockoutLevel)`.
     - Clear `failedTimestamps`.
     - Write `BRUTE_FORCE_LOCKOUT` audit entry to `security_audit_logs`.
     - Throw `RateLimitExceededException(retryAfterSeconds, ...)`.
2. **On invalid credentials** (`recordFailure(endpoint, clientIp, accountKey)`):
   - Prune timestamps older than `now - 15m` and append `now` to both IP and Account buckets.
3. **On valid credentials** (`recordSuccess(endpoint, clientIp, accountKey)`):
   - Remove both IP and Account buckets for that endpoint so legitimate users reset cleanly.

---

## 2. Audit Log Persistence (`public.security_audit_logs`)

Reuses existing JPA entity `com.swift.modules.auth.model.SecurityAuditLog`:

| Column | Value on Lockout |
|--------|------------------|
| `user_id` | Parsed `UUID` if `accountKey` is a valid UUID, else `null` |
| `user_email` | Normalized email if available, else `"security@swift.ph"` |
| `action` | `"BRUTE_FORCE_LOCKOUT"` |
| `severity` | `"security_alert"` |
| `terminal_ip` | Sanitized client IP (`X-Forwarded-For` first hop or `remoteAddr`) |
| `metadata` | `{ "endpoint": "...", "lockoutKeyType": "IP|ACCOUNT|IP_AND_ACCOUNT", "retryAfterSeconds": 900, "lockoutLevel": 1, "lockedAt": "<ISO-8601>" }` (NO raw secrets/PINs) |

---

## 3. Cookie Security Matrix

| Cookie Name | Purpose | `HttpOnly` | `Secure` (prod) | `SameSite` | `Path` |
|-------------|---------|------------|-----------------|------------|--------|
| `swift-session-role` | Session role claim | `true` | `true` | `Lax` | `/` |
| `swift-staff-session` | Kiosk staff UUID | `true` | `true` | `Lax` | `/` |
| `swift_admin_elevated` | 1-hour master admin elevation | `true` | `true` | `Strict` | `/` |
| `swift-user-name` | UI display greeting | `false` | `true` | `Lax` | `/` |
| `XSRF-TOKEN` | Double-submit CSRF token | `false` | `true` | `Lax` | `/` |
