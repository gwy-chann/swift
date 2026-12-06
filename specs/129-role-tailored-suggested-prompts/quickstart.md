# Verification Quickstart: Role-Tailored Suggested Prompts (SIAA-129)

## 1. Automated Verification

Run from the worktree root (`swift/.worktrees/SIAA-129`):

```bash
# TypeScript static typecheck
npx tsc --noEmit

# ESLint check
npm run lint

# Unit tests (includes SIAA-128 & SIAA-129 test suites)
npm test
```

## 2. Manual Walkthrough Scenarios

### Scenario 1 — Cashier Empty State
1. Sign in as an active **Cashier** and navigate to `/staff/pos`.
2. Click the lower-right circular AI Assistant FAB (`Ask SWIFT AI`).
3. Verify the welcome header reads:
   > `Hi! I'm SWIFT AI — a read-only assistant grounded in SWIFT's live data. Ask me anything about our shop records:`
4. Verify the `"Suggested questions"` section displays exactly 4 Cashier chips:
   - `Which brake pads fit a Honda Click 125i?`
   - `Which service bays are currently available?`
   - `What are the active labor services and rates?`
   - `Which products are currently low in stock or out of stock?`
5. Confirm none of the chips reference Admin-only sales totals, markup rules, cost margins, or staff shifts.

### Scenario 2 — Admin Empty State
1. Sign in as an active **Admin** and navigate to `/admin`.
2. Click the lower-right circular AI Assistant FAB.
3. Verify the welcome header and `"Suggested questions"` section display exactly 4 Admin chips:
   - `Which products are currently below their minimum stock threshold?`
   - `Summarize today's sales transactions by payment method.`
   - `What are the current retail, wholesale, and aftermarket markup rules?`
   - `Which staff members are currently clocked in on shift?`

### Scenario 3 — One-Click Prompt Submission & Double-Submit Guard
1. With the suggested prompt chips visible, click any chip once (or rapidly double-click).
2. Verify:
   - The exact chip text appears immediately as a right-aligned user bubble (no Enter key required).
   - The welcome header and suggested prompt chips collapse immediately.
   - Only one `POST /api/ai/chat` network request is dispatched while loading.
   - The typing indicator appears and the assistant reply renders beneath it.

### Scenario 4 — New Chat Restoration
1. After receiving a reply (or while a message thread is non-empty), click **`New Chat`** in the chat panel header.
2. Verify the message list clears and the role-appropriate welcome header + 4 suggested prompt chips reappear immediately.

### Scenario 5 — Keyboard Accessibility & Theme Check
1. Open the chat panel, press `Tab` to navigate through the suggested prompt buttons, and press `Enter` or `Space` to trigger a chip.
2. Toggle Light and Dark mode and confirm crisp readability, clean multi-line wrapping without horizontal overflow, and zero hardcoded color artifacts.
