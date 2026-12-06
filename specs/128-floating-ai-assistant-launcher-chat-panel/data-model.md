# Data Model & State Architecture: SIAA-128

**Feature**: Floating Lower-Right AI Assistant Launcher & Chat Panel (Admin & Cashier)

---

## 1. Persistence Strategy (v1)
- **Database Migrations**: None. Per `SIAA-128`, session chat history lives exclusively in client React state (`useState`) and resets on `"New Chat"` or page reload.
- **Read-Only Existing Table Reference**:
  - `profiles` (`Profile` model in `prisma/schema.prisma`):
    - `id: uuid` (matches Supabase `auth.users.id`)
    - `role: user_role` (`'admin' | 'staff' | 'cashier' | 'mechanic' | 'inventory_clerk'`)
    - `status: string` (`'Active' | 'Inactive' | 'Suspended'`)

---

## 2. Domain Entities & DTOs

### `AiRoleScope`
```ts
export type AiRoleScope = "admin" | "cashier";
```
Represents the authorized operational scope granted to the AI assistant for the current authenticated user.

### `AiChatRole`
```ts
export type AiChatRole = "user" | "assistant";
```

### `AiChatMessage` (API Wire Format)
```ts
export interface AiChatMessage {
  role: AiChatRole;
  content: string;
}
```

### `ClientChatMessage` (UI Thread State)
```ts
export interface ClientChatMessage extends AiChatMessage {
  id: string;
  createdAt: string; // ISO timestamp for accessible labeling
}
```

### `AiChatRequest` (`POST /api/ai/chat`)
```ts
export interface AiChatRequest {
  messages: AiChatMessage[];
}
```

### `AiChatResponse` (`POST /api/ai/chat`)
```ts
export interface AiChatResponse {
  reply: string;
  roleScope: AiRoleScope;
}
```

### `AiChatErrorResponse`
```ts
export interface AiChatErrorResponse {
  error: string;
  code:
    | "UNAUTHENTICATED"
    | "FORBIDDEN_ROLE"
    | "INACTIVE_ACCOUNT"
    | "INVALID_REQUEST"
    | "AI_NOT_CONFIGURED"
    | "AI_UPSTREAM_ERROR";
}
```

---

## 3. UI Component State Machine

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> OpenIdle: Click FAB
    OpenIdle --> Closed: Click X / Click FAB / Press Escape
    OpenIdle --> Sending: Submit non-empty message (Enter / Send)
    Sending --> OpenIdle: Receive 200 { reply, roleScope }
    Sending --> OpenError: Receive 4xx/5xx or Network Error
    OpenError --> Sending: Retry / Submit new message
    OpenError --> OpenIdle: Click "New Chat" (clears messages & error)
    OpenIdle --> OpenIdle: Click "New Chat" (clears messages)
    OpenError --> Closed: Click X / Press Escape
```

---

## 4. Auth & RBAC Evaluation Decision Table

| Supabase `auth.getUser()` | Profile Found | `profile.status` | `profile.role` | Result | HTTP Status |
| --- | --- | --- | --- | --- | --- |
| `null` / error | — | — | — | Reject (`UNAUTHENTICATED`) | `401` |
| Valid user | No | — | — | Reject (`FORBIDDEN_ROLE`) | `403` |
| Valid user | Yes | `"Inactive"` / `"Suspended"` | Any | Reject (`INACTIVE_ACCOUNT`) | `403` |
| Valid user | Yes | `"Active"` | `"mechanic"` / `"inventory_clerk"` / `"staff"` | Reject (`FORBIDDEN_ROLE`) | `403` |
| Valid user | Yes | `"Active"` | `"admin"` | Allow (`roleScope: "admin"`) | `200` |
| Valid user | Yes | `"Active"` | `"cashier"` | Allow (`roleScope: "cashier"`) | `200` |
