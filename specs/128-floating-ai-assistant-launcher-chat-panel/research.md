# Technical Research & Architecture Decisions: SIAA-128

**Feature**: Floating Lower-Right AI Assistant Launcher & Chat Panel (Admin & Cashier)
**Date**: 2026-12-06

---

## 1. Stack & Codebase Findings

### Next.js & React Runtime
- **Next.js**: `16.3.8` (App Router) with React `19.2.8`, TypeScript `5`, Tailwind CSS `v4` (`@tailwindcss/postcss`).
- **Icons**: `lucide-react` `^1.52.0` (already installed; provides `Sparkles`, `Bot`, `SendHorizontal`, `RotateCcw`, `X`, `ShieldCheck`, `AlertCircle`).
- **Testing**: Node built-in test runner via `npm test`:
  `node --env-file=.env.test --experimental-strip-types --test --test-concurrency=1 "lib/**/__tests__/*.test.ts"`
  - Note: Test files MUST reside under `lib/**/__tests__/*.test.ts` and use explicit `.ts` extensions on relative imports for `--experimental-strip-types` compatibility!
- **Linting**: ESLint 9 (`eslint-config-next` + `eslint-plugin-sonarjs`), run via `npm run lint`.

### Authentication & Profile Resolution
- `lib/supabase/server.ts` exports `createClient()` (cookie-aware `@supabase/ssr` client) and `createAdminClient()` (service-role client for profile lookups bypassing RLS).
- `prisma/schema.prisma` defines `Profile` mapped to `profiles`:
  - `id: String @id @db.Uuid`
  - `role: UserRole` (`admin | staff | cashier | mechanic | inventory_clerk`)
  - `status: String @default("Active")` (`Active | Inactive | Suspended`)
- `lib/auth/session-guards.ts` exports `getServerSession()` used by `app/admin/layout.tsx` and `app/staff/layout.tsx`.
- For `POST /api/ai/chat`, SIAA-128 mandates:
  > Verify Supabase session via `createClient().auth.getUser()` and fetch `Profile.role` and `Profile.status` from Prisma/Supabase. Allow ONLY active profiles with role in `['admin', 'cashier']`. Return `401` if unauthenticated; return `403` if role is not `admin`/`cashier` or `status !== 'Active'`.
- Using `createClient().auth.getUser()` followed by `createAdminClient().from("profiles").select("role, status").eq("id", user.id).single()` (with Prisma fallback if needed, or clean injectable dependency) guarantees strict server-side verification without trusting client cookies or headers.

### Layout & Z-Index Analysis
- `app/admin/layout.tsx` renders `<AdminLayoutShell>{children}</AdminLayoutShell>` after validating `session` via `getServerSession()` and `evaluateRouteAccess("/admin", session)`.
- `app/staff/layout.tsx` returns early for `/staff/pos/scanner` (no shell, no auth), then validates `session` and renders `<StaffLayoutShell sessionUser={...}>{children}</StaffLayoutShell>`.
- All SWIFT modals (`CashTenderModal`, `ThermalReceiptModal`, `CustomerIntakeModal`, `ScannerPairingModal`, `CustomLaborModal`, `ManagerOverrideModal`, `AdminMobileDrawer`, `StaffMobileDrawer`) use `fixed inset-0 z-50`.
- **Decision**: Render the AI Assistant FAB and Chat Panel at `z-40` (with `print:hidden`) so they float above normal page content, headers, and cards, while automatically staying underneath any open `z-50` modal.
- **POS Checkout Non-Overlap**: `app/staff/pos/page.tsx` renders `<section id="view-staff-pos" className="flex flex-col gap-3 h-[calc(100vh-6.5rem)] ...">` with `HybridCartPane` on the right and its `Complete Sale` CTA at the very bottom-right. Adding bottom clearance (`pb-16` on `/staff/pos` or `h-[calc(100vh-10.5rem)]` on desktop) ensures the `Complete Sale` button sits cleanly above the `fixed bottom-5 right-5` circular FAB (56px tall + 20px bottom offset = 76px).

### Google Gemini SDK Selection
- **Decision**: Install `@google/genai` (official Google Gen AI JavaScript/TypeScript SDK).
- **Rationale**:
  - Explicitly recommended first in SIAA-128.
  - Zero extra framework dependencies; clean `new GoogleGenAI({ apiKey })` and `ai.models.generateContent({ model, contents, config: { systemInstruction } })` API.
  - Supports multi-turn conversation history (`contents: [{ role: 'user' | 'model', parts: [{ text }] }]`).
  - Default model: `process.env.GEMINI_MODEL || "gemini-2.5-flash"`.
  - API key: strictly `process.env.GEMINI_API_KEY` (server-side only; never `NEXT_PUBLIC_*`).
- **Missing API Key Handling**: If `GEMINI_API_KEY` is not set in `.env.local`, the route returns a clean HTTP `503 Service Unavailable` JSON error (`{ error: "AI Assistant is not configured. Missing GEMINI_API_KEY on server." }`) instead of crashing or leaking stack traces.

### Lightweight Safe Markdown Rendering
- Rather than adding heavy markdown/sanitizer bundles (`react-markdown` + `rehype-sanitize`), we can implement a clean, XSS-safe React Markdown renderer (`components/ai/chat-markdown.tsx`) that parses:
  - Headings (`###`, `##`)
  - Bullet lists (`- `, `* `) and numbered lists (`1. `)
  - Markdown pipe tables (`| Col | Col |`)
  - Inline formatting: `**bold**`, `` `inline code` ``
  - Plain paragraphs with preserved line breaks
- Because it renders React elements directly (never `dangerouslySetInnerHTML`), it is inherently immune to XSS while keeping the bundle tiny and styling 100% compliant with SWIFT design tokens.

### Tailwind CSS v4 Compliance
- Use canonical v4 utilities (e.g., `bg-linear-to-*` if any gradient is used, semantic token classes `bg-primary`, `bg-bg-surface`, `bg-bg-muted`, `border-border`, `text-text-primary`, `text-text-secondary`, `text-text-muted`, `text-text-light`, `bg-info-light`, `text-info`, `bg-danger-light`, `text-danger`).
- Zero hardcoded hex/rgb values in any component file.
