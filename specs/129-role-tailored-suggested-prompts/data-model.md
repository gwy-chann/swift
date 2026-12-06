# Data Model: Role-Tailored Suggested Prompts (SIAA-129)

**Jira Ticket**: `SIAA-129`
**Storage**: Static typed TypeScript configuration (`lib/ai/suggested-prompts.ts`) + ephemeral React UI state in `AiAssistantWidget` (zero database schema changes).

---

## 1. Domain Entities & Value Objects

### `SuggestedPromptDomain`
Categorizes each suggested prompt according to its downstream SWIFT query domain (`SIAA-130`–`SIAA-132`):
```ts
export type SuggestedPromptDomain =
  | "fitment"
  | "workshop"
  | "inventory"
  | "sales"
  | "pricing"
  | "shifts";
```

### `SuggestedPrompt`
Immutable descriptor for a single clickable suggested prompt chip:
```ts
export interface SuggestedPrompt {
  readonly id: string;
  readonly prompt: string;
  readonly domain: SuggestedPromptDomain;
}
```

### `SuggestedPromptsByRole`
Exhaustive map keyed by `AiRoleScope` (`"admin" | "cashier"`):
```ts
export type SuggestedPromptsByRole = Readonly<
  Record<AiRoleScope, readonly SuggestedPrompt[]>
>;
```

---

## 2. Canonical Role Prompt Catalog

| Role Scope | ID | Domain | Exact Prompt Text |
| :--- | :--- | :--- | :--- |
| `cashier` | `cashier-fitment-brake-pads` | `fitment` | `Which brake pads fit a Honda Click 125i?` |
| `cashier` | `cashier-workshop-bays` | `workshop` | `Which service bays are currently available?` |
| `cashier` | `cashier-workshop-labor-rates` | `workshop` | `What are the active labor services and rates?` |
| `cashier` | `cashier-inventory-low-stock` | `inventory` | `Which products are currently low in stock or out of stock?` |
| `admin` | `admin-inventory-min-threshold` | `inventory` | `Which products are currently below their minimum stock threshold?` |
| `admin` | `admin-sales-today-payment` | `sales` | `Summarize today's sales transactions by payment method.` |
| `admin` | `admin-pricing-markup-rules` | `pricing` | `What are the current retail, wholesale, and aftermarket markup rules?` |
| `admin` | `admin-shifts-clocked-in` | `shifts` | `Which staff members are currently clocked in on shift?` |

---

## 3. UI Empty-State & Submission State Machine

```mermaid
stateDiagram-v2
    [*] --> EmptyIdle : Panel opened (messages.length === 0)
    EmptyIdle --> Sending : User clicks suggested prompt chip OR submits composer
    note right of EmptyIdle
      Welcome header + 4 role-scoped chips visible
      Chips enabled (disabled=false)
    end note
    Sending --> ActiveThread : POST /api/ai/chat succeeds (assistant reply appended)
    Sending --> ActiveThreadWithError : POST /api/ai/chat fails (error banner shown)
    note right of Sending
      messages.length >= 1 -> chips collapsed
      isLoading=true & inFlightRef=true -> duplicate submit blocked
    end note
    ActiveThread --> EmptyIdle : User clicks "New Chat"
    ActiveThreadWithError --> EmptyIdle : User clicks "New Chat"
    Sending --> EmptyIdle : User clicks "New Chat" (aborts in-flight fetch)
```
