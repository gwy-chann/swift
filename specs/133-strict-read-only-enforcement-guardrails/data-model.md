# Data Model & Runtime Structures: SIAA-133

## 1. Read-Only Prisma Allowlist & Denylist

### Allowed Prisma Model Methods (`ALLOWED_PRISMA_READ_METHODS`)
```ts
export const ALLOWED_PRISMA_READ_METHODS = new Set([
  "findMany",
  "findFirst",
  "findUnique",
  "count",
  "aggregate",
  "groupBy",
] as const);
```

### Explicitly Forbidden Prisma Methods (`FORBIDDEN_PRISMA_WRITE_METHODS`)
```ts
export const FORBIDDEN_PRISMA_WRITE_METHODS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
  "$executeRaw",
  "$executeRawUnsafe",
  "$queryRaw",
  "$queryRawUnsafe",
  "$transaction",
] as const);
```

## 2. Read-Only Tool Registry Entities

### `ReadOnlyToolContext`
- `prisma: ReadOnlyPrismaClient | null` — Runtime Proxy enforcing `ALLOWED_PRISMA_READ_METHODS`.
- `roleScope: AiRoleScope` — `"admin" | "cashier"`.
- `userId: string` — Authenticated user UUID.

### `ReadOnlyAiTool<TArgs, TResult>`
- `name: string` — Snake_case read-only identifier (e.g., `search_inventory_parts`).
- `description: string` — Natural-language description for Gemini function calling.
- `accessMode: "read-only"` — Immutable marker.
- `allowedRoles: readonly AiRoleScope[]` — Role visibility constraint.
- `declaration: FunctionDeclaration` — `@google/genai` function declaration.
- `execute: (args: TArgs, context: ReadOnlyToolContext) => Promise<TResult>` — Pure read-only executor.

### `ReadOnlyViolationError`
- Custom `Error` subclass thrown when:
  - A tool attempts to call a non-whitelisted Prisma method on `ReadOnlyPrismaClient`.
  - A caller attempts to register a tool with `accessMode !== "read-only"` or a mutating verb prefix.
  - A caller attempts to execute a tool not registered or outside the user's `roleScope`.

## 3. Action-Refusal Guardrail Entities

### `SwiftMutationDomain`
`"inventory" | "rates" | "pos" | "attendance" | "users" | "motomatcher" | "workshop" | "generic"`

### `ActionRefusalDecision`
```ts
export type ActionRefusalDecision =
  | { refused: false }
  | {
      refused: true;
      domain: SwiftMutationDomain;
      recommendedRoutes: string[];
      reply: string;
    };
```

## 4. Database Schema Impact
- **Zero schema migrations**: This feature adds no new database tables or columns. All enforcement is strictly in the application/API/tooling layer.
