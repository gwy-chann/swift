# Requirements Quality Checklist: SIAA-128

**Feature**: Floating Lower-Right AI Assistant Launcher & Chat Panel (Admin & Cashier)
**Ticket**: `SIAA-128`

---

## 1. Completeness & Traceability
- [x] User story matches Jira `SIAA-128` verbatim (Admin & Cashier, persistent lower-right FAB, non-blocking chat panel).
- [x] All 5 Gherkin acceptance scenarios from `SIAA-128` are captured and testable.
- [x] Dependencies (`SIAA-127` parent, blocks `SIAA-129`–`SIAA-135`) and v1 scope boundaries (no DB persistence) are explicitly documented.

## 2. UI / UX & Layout
- [x] Circular FAB anchored at lower-right (`fixed bottom-5 right-5`, 56px diameter `h-14 w-14`, `rounded-full`, `shadow-lg`).
- [x] FAB uses `lucide-react` icon (`Sparkles`), `aria-label="Open SWIFT AI Assistant"`, and tooltip `title="Ask SWIFT AI"`.
- [x] Chat panel opens smoothly above lower-right FAB: desktop ~390px–410px wide, `max-h-[70vh]`; mobile near-full-width bottom sheet.
- [x] Header includes title `SWIFT AI Assistant`, visible `Read-Only` badge, `New Chat` reset button, and Close (`X`) button.
- [x] Message thread distinguishes user vs. assistant bubbles, auto-scrolls, renders safe Markdown (lists, bold, inline code, tables), and shows loading/typing indicator.
- [x] Composer supports `Enter` to send, `Shift+Enter` for newline, `Escape` to close panel, and disables Send when blank or in flight.
- [x] Non-obstruction: FAB uses `z-40` (below SWIFT `z-50` modals), includes `print:hidden`, and `/staff/pos` reserves bottom clearance above the FAB so `Complete Sale` is unobstructed.

## 3. Security, Auth & RBAC
- [x] `POST /api/ai/chat` verifies Supabase session via `createClient().auth.getUser()`.
- [x] Profile `role` and `status` verified server-side from `profiles` table.
- [x] Unauthenticated requests return HTTP `401`.
- [x] Inactive/Suspended profiles or non-`admin`/`cashier` roles (`mechanic`, `inventory_clerk`, `staff`) return HTTP `403`.
- [x] FAB mounted only in `app/admin/layout.tsx` (`admin`) and `app/staff/layout.tsx` (`cashier` or `admin`); never on `/login`, `/`, `/manual`, or `/staff/pos/scanner`.
- [x] `GEMINI_API_KEY` is strictly server-side (`process.env.GEMINI_API_KEY`), never `NEXT_PUBLIC_*`, and verified absent from `.next/static/` client build output.

## 4. Design Tokens & Accessibility (WCAG 2.1 AA)
- [x] Zero hardcoded hex/rgb color literals in new UI components; exclusively uses SWIFT design tokens (`app/globals.css`).
- [x] Verified compatible with both Light Mode and Dark Mode (`.dark` / `[data-theme="dark"]`).
- [x] Keyboard-navigable (`Tab`, `Enter`, `Shift+Enter`, `Escape`), visible focus rings, `role="dialog"`, `aria-live="polite"` thread, `aria-expanded` on FAB.
