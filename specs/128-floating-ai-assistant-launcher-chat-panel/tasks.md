# Implementation Tasks: SIAA-128

**Feature**: Floating Lower-Right AI Assistant Launcher & Chat Panel (Admin & Cashier)
**Ticket**: `SIAA-128`

---

## Phase 1: Dependencies & Environment
- [x] T001 Install `@google/genai` in `package.json` and bootstrap worktree `node_modules`

## Phase 2: Domain Contracts, Auth/RBAC Guard & Validation (TDD)
- [x] T002 Create `lib/ai/types.ts` with request/response, auth evaluation, and limit constants
- [x] T003 Create `lib/ai/auth-guard.ts` with `evaluateAiChatAccess`, `resolveAiAssistantVisibility`, and `resolveAiChatAuth`
- [x] T004 Create `lib/ai/validation.ts` with `validateAiChatRequest`
- [x] T005 Create `lib/ai/gemini-client.ts` wrapping `@google/genai` with server-only `GEMINI_API_KEY` and `GEMINI_MODEL`
- [x] T006 Create `lib/ai/chat-service.ts` with injectable `handleAiChatPost`
- [x] T007 Create `lib/ai/__tests__/ai-chat-api.test.ts` verifying 401, 403, 400, 503, 200, and UI visibility guards

## Phase 3: API Route
- [x] T008 Create `app/api/ai/chat/route.ts` exposing `POST /api/ai/chat`

## Phase 4: UI Components & Layout Mounting
- [x] T009 Create `components/ai/chat-markdown.tsx` (XSS-safe Markdown renderer for structured SWIFT responses)
- [x] T010 Create `components/ai/ai-assistant-widget.tsx` (Lower-right circular FAB + non-blocking chat panel + keyboard shortcuts)
- [x] T011 Mount `AiAssistantWidget` in `app/admin/layout.tsx` (active `admin`) and `app/staff/layout.tsx` (active `cashier` or `admin`)
- [x] T012 Reserve bottom clearance on `app/staff/pos/page.tsx` so the lower-right FAB never overlaps the POS `Complete Sale` button

## Phase 5: Verification & Convergence
- [x] T013 Run `npm test` (SIAA-128 suite: 16/16 pass), `npx tsc --noEmit` (0 errors), `eslint` (0 errors/warnings), and `npm run build` (passed)
- [x] T014 Verify `GEMINI_API_KEY` is completely absent from `.next/static/` client build output
- [x] T015 Mark tasks complete, commit atomically per layer, and open PR
