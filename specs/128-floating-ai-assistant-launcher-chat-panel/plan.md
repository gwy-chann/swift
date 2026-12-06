# Technical Implementation Plan: SIAA-128

**Feature**: Floating Lower-Right AI Assistant Launcher & Chat Panel (Admin & Cashier)
**Ticket**: `SIAA-128`
**Branch**: `feat/SIAA-128-floating-ai-assistant-launcher`

---

## 1. Architecture Overview

```mermaid
flowchart LR
    AdminLayout["app/admin/layout.tsx\n(role === 'admin')"] --> Widget["components/ai/ai-assistant-widget.tsx\n('use client')"]
    StaffLayout["app/staff/layout.tsx\n(role in ['cashier', 'admin'])"] --> Widget
    Widget --> Markdown["components/ai/chat-markdown.tsx"]
    Widget -- "POST /api/ai/chat\n{ messages }" --> Route["app/api/ai/chat/route.ts"]
    Route --> Handler["lib/ai/chat-service.ts\n(Auth + RBAC + Validation + Gemini)"]
    Handler --> Auth["Supabase auth.getUser()\n+ profiles(role, status)"]
    Handler --> Gemini["@google/genai\n(GEMINI_API_KEY, GEMINI_MODEL)"]
```

---

## 2. File & Boundary Mapping

### Dependencies
- `package.json`: Add `@google/genai` (official Google Gemini SDK).

### Server / Domain Layer (`lib/ai/`)
1. `lib/ai/types.ts`
   - Shared TypeScript interfaces (`AiRoleScope`, `AiChatMessage`, `AiChatRequest`, `AiChatResponse`, `AiChatErrorResponse`, `AiAuthEvaluation`, `AI_CHAT_LIMITS`).
2. `lib/ai/auth-guard.ts`
   - Pure `evaluateAiChatAccess(userId, profile)` returning `401` / `403` / `allowed` with `roleScope`.
   - Pure `canRenderAiAssistant(params)` helper used by layouts (`admin` / `cashier` + `isAuthenticated` + `!isInactive`).
   - `resolveAiChatAuth()` server helper that calls `createClient().auth.getUser()` and fetches `role, status` from `profiles` via `createAdminClient()` (with Prisma fallback).
3. `lib/ai/validation.ts`
   - Pure `validateAiChatRequest(body)` validating `messages` array shape, allowed roles (`user | assistant`), non-empty trimmed content, max message count (`40`), max character length (`4000`), and ensuring the last message is from `user`.
4. `lib/ai/gemini-client.ts`
   - Server-only Gemini wrapper using `@google/genai` (`GoogleGenAI`), reading strictly `process.env.GEMINI_API_KEY` and `process.env.GEMINI_MODEL || "gemini-2.5-flash"`.
   - Builds role-scoped read-only SWIFT system instruction (`admin` vs `cashier`).
   - Maps conversation messages (`user` -> `"user"`, `assistant` -> `"model"`).
5. `lib/ai/chat-service.ts`
   - Orchestrates `handleAiChatPost(request, deps)` with full dependency injection (`resolveAuth`, `generateReply`) so unit/integration tests can test `401`, `403`, `400`, `503`, `502`, and `200` flows cleanly in Node without live network calls.

### API Route Layer (`app/api/ai/chat/`)
6. `app/api/ai/chat/route.ts`
   - Exports `dynamic = "force-dynamic"` and `POST(request: Request)` delegating to `handleAiChatPost`.

### UI Component Layer (`components/ai/`)
7. `components/ai/chat-markdown.tsx`
   - Lightweight, XSS-safe React Markdown renderer (bold, inline code, bullet/numbered lists, Markdown tables, headings) styled with SWIFT design tokens.
8. `components/ai/ai-assistant-widget.tsx`
   - Client component (`"use client"`) containing:
     - Persistent lower-right circular FAB (`fixed bottom-5 right-5 z-40 h-14 w-14 rounded-full bg-primary text-text-light shadow-lg print:hidden`).
     - Smooth non-blocking Chat Panel (`fixed bottom-20 inset-x-3 sm:inset-x-auto sm:right-5 sm:w-[400px] max-h-[70vh] z-40 rounded-xl border border-border bg-bg-surface shadow-lg print:hidden`).
     - Header: `"SWIFT AI Assistant"`, `"Read-Only"` badge, `"New Chat"` button, Close (`X`) button.
     - Message thread: auto-scrolling container, empty welcome state, user vs. assistant bubbles, typing indicator, inline error alert.
     - Composer: auto-sizing textarea (`Enter` to send, `Shift+Enter` for newline, `Escape` to close), disabled Send button when blank or loading.

### Layout & POS Integration
9. `app/admin/layout.tsx`
   - Conditionally render `<AiAssistantWidget roleScope="admin" />` when `canRenderAiAssistant(...)` is true.
10. `app/staff/layout.tsx`
    - Conditionally render `<AiAssistantWidget roleScope={...} />` when `canRenderAiAssistant(...)` is true (active `cashier` or `admin`; excluded for `mechanic`, `inventory_clerk`, `staff`, and `/staff/pos/scanner`).
11. `app/staff/pos/page.tsx`
    - Reserve bottom clearance (`pb-16` / `h-[calc(100vh-10.5rem)]` on desktop) so the lower-right FAB never overlaps the `Complete Sale` checkout button in `HybridCartPane`.

### Tests (`lib/ai/__tests__/`)
12. `lib/ai/__tests__/ai-chat-api.test.ts`
    - Comprehensive test suite covering:
      - `401` for unauthenticated user
      - `403` for inactive / suspended profile
      - `403` for disallowed roles (`mechanic`, `inventory_clerk`, `staff`) and missing profile
      - `200` for active `admin` (`roleScope: "admin"`) and active `cashier` (`roleScope: "cashier"`)
      - `400` for invalid JSON, empty `messages`, invalid role, blank content, or oversized payload
      - `503` when `GEMINI_API_KEY` is missing
      - `canRenderAiAssistant` UI mount visibility guard (admin/cashier allowed; mechanic/inventory_clerk/inactive/unauthenticated blocked)

---

## 3. Token & Styling Mapping (Zero Hardcoded Colors)

| Element | SWIFT Semantic Classes |
| --- | --- |
| FAB Button | `bg-primary hover:bg-primary-hover text-text-light shadow-lg focus-visible:ring-border-focus` |
| Panel Container | `bg-bg-surface border-border text-text-primary shadow-lg` |
| Panel Header | `bg-bg-card border-b border-border` |
| Read-Only Badge | `bg-info-light text-info border border-info/30` |
| User Message Bubble | `bg-primary text-text-light` |
| Assistant Message Bubble | `bg-bg-muted text-text-primary border border-border` |
| Composer Input | `bg-bg-input text-text-primary placeholder:text-text-muted border-border focus:border-border-focus` |
| Error Banner | `bg-danger-light text-danger border border-danger/30` |
