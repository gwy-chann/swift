# Data Model & State Machines: SIAA-142

## 1. Signed Scanner Pairing Token Payload

```ts
export interface ScannerPairingTokenPayload {
  /** Scanner session key (e.g. "pos-T1-a1b2c3d4-m9abc") */
  sk: string;
  /** POS terminal identifier (e.g. "T1", "ADMIN-01") */
  tid: string;
  /** Issued-at timestamp (epoch ms) */
  iat: number;
  /** Expiration timestamp (epoch ms) */
  exp: number;
}
```

**Wire Format**: `<base64url(JSON.stringify(payload))>.<base64url(HMAC-SHA256(secret, payloadB64))>`

## 2. Scanner Session Info (Extended)

Extends `ScannerSessionInfo` with an optional signed `pairingToken`:
- `sessionKey: string`
- `terminalId: string`
- `createdAt: number`
- `expiresAt: number`
- `pairingUrl: string` (now includes `?session=<sessionKey>&token=<pairingToken>`)
- `pairingToken?: string`

## 3. Bounded Scanner Channel Registry State

```ts
export interface ActiveChannelEntry<TChannel> {
  channelName: string;
  channel: TChannel;
  createdAt: number;
  lastUsedAt: number;
}
```

**Invariants**:
- `entries.size <= maxChannels` (default `50`)
- On every `getOrCreate` or `evictExpired(now)`:
  - Any entry with `now - entry.lastUsedAt >= idleTtlMs` (default `15 * 60 * 1000` ms) is removed and cleaned up (`onEvict(entry.channel)`).
  - If inserting a new channel would exceed `maxChannels`, the entry with the oldest `lastUsedAt` is evicted and cleaned up first.

## 4. API & Server Action Authorization Model

| Boundary | Required Auth | Allowed Roles | Validation | Error Format |
|---|---|---|---|---|
| `POST /api/pos/scanner/session` | Session | `admin`, `staff` | Zod `createScannerSessionSchema` | `{ success: false, code, error }` |
| `POST /api/pos/scanner/event` | HMAC Pairing Token | Token bound to `sessionKey` | Zod `scannerEventBodySchema` | `{ success: false, code, error }` |
| `GET /api/pos/scanner/stream` | HMAC Pairing Token | Token bound to `sessionKey` | Zod `scannerStreamQuerySchema` | `{ success: false, code, error }` |
| `PATCH /api/v1/analytics/work-orders/[id]/status` | Session | `admin`, `staff` (`mechanic`, `admin`) | Zod `workOrderIdSchema` + `updateWorkOrderStatusSchema` | `{ success: false, code, error }` |
| `GET /api/auth/force-logout` | Public (self-logout) | Any | Zod `forceLogoutNoticeSchema` allowlist | 307 Redirect |
| `GET /api/auth/session-status` | Session probe | Any | None | `{ active, status, reason }` + `no-store` |
| `POST /api/ai/chat` | Session | Active `admin`, `cashier` | `validateAiChatRequest` | `{ error, code, retryable }` |
| `lib/actions/motomatcher-actions.ts` | Session | `admin`, `staff` | Zod `fitmentMatrixQuerySchema` | Sanitized fallback / error |
| Admin Server Actions (`lib/admin/*`, `lib/analytics/*`, `lib/repairs/*`) | Session | `admin` (reads where shared: `admin`, `staff`) | Zod schemas | Sanitized `{ success: false, code, error }` |
| POS / Workshop Server Actions (`lib/pos/*`, `lib/workshop/*`) | Session | `admin`, `staff` | Zod schemas | Sanitized `{ success: false, code, error }` |
