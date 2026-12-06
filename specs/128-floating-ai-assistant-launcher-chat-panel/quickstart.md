# Quickstart & Verification Guide: SIAA-128

## 1. Environment Setup

Ensure `.env.local` (server-side only — never prefix with `NEXT_PUBLIC_`) contains:
```env
GEMINI_API_KEY=your-google-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
```
(`GEMINI_MODEL` is optional and defaults to `gemini-2.5-flash`.)

## 2. Automated Verification Commands

Run inside the worktree root:
```bash
# Unit & integration tests (401/403 RBAC, validation, Gemini adapter, route handler)
npm test

# TypeScript static typecheck
npx tsc --noEmit

# ESLint check
npm run lint

# Production build & verify GEMINI_API_KEY is absent from client bundle
npm run build
```

## 3. Manual Walkthrough Scenarios

### Scenario 1: Admin Portal (`/admin/inventory`)
1. Sign in as an Active Admin and open `/admin/inventory`.
2. Confirm the circular blue FAB appears at the lower-right corner (`bottom-5 right-5`) with tooltip `"Ask SWIFT AI"`.
3. Click the FAB. Confirm the chat panel opens smoothly above it without navigating away, showing `"SWIFT AI Assistant"`, `"Read-Only"` badge, `"New Chat"`, and `"X"` close button.
4. Type a question, press `Enter`, confirm message appears immediately, composer disables with typing indicator, and Gemini reply renders cleanly with Markdown formatting.

### Scenario 2: Cashier POS (`/staff/pos`)
1. Sign in as an Active Cashier and open `/staff/pos`.
2. Confirm the circular FAB appears in the lower-right corner and does NOT cover or obstruct the `"Complete Sale"` primary checkout CTA button.
3. Open any POS modal (e.g., Cash Tender / Custom Labor) and confirm the modal backdrop (`z-50`) renders cleanly above the AI Assistant FAB (`z-40`).

### Scenario 3: Unauthorized / Unauthenticated Blocking
1. Visit `/login`: confirm no AI Assistant FAB is rendered.
2. Sign in as a `mechanic` or `inventory_clerk`: confirm no AI Assistant FAB is rendered on `/staff/*`.
3. Send an unauthenticated `POST /api/ai/chat`: confirm HTTP `401`.
4. Send `POST /api/ai/chat` as an inactive profile or disallowed role: confirm HTTP `403`.

### Scenario 4: Reset & Close
1. Click `"New Chat"`: confirm conversation history resets to the welcome state.
2. Press `Escape` or click `X`: confirm the chat panel closes back into the circular FAB.
3. Toggle Light and Dark mode and inspect desktop (`1440px`) and mobile (`390px`) viewports.
