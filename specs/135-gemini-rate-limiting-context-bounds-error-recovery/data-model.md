# Data Model & State Machines: SIAA-135

## 1. Constants & Limits (`AI_CHAT_LIMITS`)

| Constant | Value | Purpose |
| :--- | :--- | :--- |
| `MAX_MESSAGES` | `40` | Maximum client session history accepted by `POST /api/ai/chat` |
| `MAX_USER_MESSAGE_LENGTH` | `1000` | Maximum trimmed characters for any `role: "user"` message |
| `MAX_ASSISTANT_MESSAGE_LENGTH` | `4000` | Maximum trimmed characters for historical `role: "assistant"` messages |
| `MAX_CONTEXT_MESSAGES` | `8` | Maximum recent messages forwarded to Gemini (4 user/assistant pairs) |
| `MAX_OUTPUT_TOKENS` | `768` | Gemini `maxOutputTokens` cap |
| `REQUEST_TIMEOUT_MS` | `20_000` | Upstream Gemini request timeout (20 seconds) |
| `MAX_TOOL_PAYLOAD_BYTES` | `16_384` | Maximum serialized byte size for DB tool payloads |
| `RATE_LIMIT_PER_MINUTE` | `15` | Rolling 60-second per-user request limit |
| `RATE_LIMIT_PER_DAY` | `150` | Rolling 24-hour per-user request limit |
| `MINUTE_WINDOW_MS` | `60_000` | 1-minute sliding window duration |
| `DAY_WINDOW_MS` | `86_400_000` | 24-hour sliding window duration |

---

## 2. Domain Entities & DTOs

### `AiRateLimitDecision`
```ts
export type AiRateLimitDecision =
  | {
      allowed: true;
      remainingMinute: number;
      remainingDay: number;
    }
  | {
      allowed: false;
      window: "minute" | "day";
      retryAfterSeconds: number;
      remainingMinute: number;
      remainingDay: number;
    };
```

### `AiChatErrorCode` (Extended)
```ts
export type AiChatErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN_ROLE"
  | "INACTIVE_ACCOUNT"
  | "INVALID_REQUEST"
  | "RATE_LIMITED"
  | "AI_NOT_CONFIGURED"
  | "AI_UPSTREAM_BUSY"
  | "AI_TIMEOUT"
  | "AI_UPSTREAM_ERROR";
```

### `AiChatErrorResponse` (Extended)
```ts
export interface AiChatErrorResponse {
  error: string;
  code: AiChatErrorCode;
  retryable?: boolean;
  retryAfterSeconds?: number;
}
```

### `AiStructuredErrorLog` (Server-Only)
```ts
export interface AiStructuredErrorLog {
  event: "ai_chat_error" | "ai_chat_rate_limited";
  code: AiChatErrorCode;
  status: number;
  userId: string;
  roleScope: AiRoleScope;
  durationMs: number;
  reason: string;
}
```

### `ClientChatErrorState` (UI State in `AiAssistantWidget`)
```ts
export interface ClientChatErrorState {
  message: string;
  code?: AiChatErrorCode;
  retryable: boolean;
  retryAfterSeconds: number;
}
```

---

## 3. Request Lifecycle State Machine

```mermaid
flowchart TD
    A[POST /api/ai/chat] --> B{resolveAuth}
    B -- 401/403 --> Z1[Return Auth Error]
    B -- Allowed userId, roleScope --> C{Parse JSON & validateAiChatRequest}
    C -- Empty or >1000 user chars --> Z2[Return 400 INVALID_REQUEST]
    C -- Valid --> D{rateLimiter.consume userId}
    D -- Exceeded 15/min or 150/day --> Z3[Log rate_limited + Return 429 Retry-After]
    D -- Allowed --> E[truncateConversationHistory last 8 msgs]
    E --> F[generateGeminiReply maxOutputTokens=768 timeout=20s]
    F -- Success --> Z4[Return 200 reply + roleScope]
    F -- AiConfigurationError --> Z5[Log server-only + Return 503 AI_NOT_CONFIGURED]
    F -- AiUpstreamBusyError 429 --> Z6[Log server-only + Return 503 AI_UPSTREAM_BUSY retryable=true]
    F -- AiTimeoutError >20s --> Z7[Log server-only + Return 504 AI_TIMEOUT retryable=true]
    F -- Other 5xx / Error --> Z8[Log server-only + Return 502 AI_UPSTREAM_ERROR retryable=true]
```
