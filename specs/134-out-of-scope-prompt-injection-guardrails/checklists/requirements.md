# Requirements Quality Checklist: SIAA-134

**Feature**: `134-out-of-scope-prompt-injection-guardrails`  
**Ticket**: `SIAA-134`

---

## 1. Functional Completeness
- [x] In-scope SWIFT operational domains are explicitly enumerated (inventory/products, bin locations, motorcycle models & MotoMatcher fitments, labor services & rates, service bays, work orders, transactions/receipts, pricing rules, Admin audit logs & analytics, staff shifts).
- [x] All 5 out-of-scope categories are explicitly enumerated (general trivia/encyclopedia, weather/news/sports, coding/homework/essays, personal/medical/legal/financial advice, external competitor pricing & ungrounded brand history).
- [x] All 4 Gherkin acceptance scenarios from Jira `SIAA-134` are captured verbatim in `spec.md`.
- [x] Standardized polite refusal templates include 2–3 role-relevant in-scope example questions for both `admin` and `cashier`.

## 2. Security & Defense-in-Depth
- [x] Hardened `systemInstruction` separates immutable policy from user input and prohibits leaking system instructions, DB schema internals, or environment secrets.
- [x] Lightweight server-side pre-filter runs before Gemini API invocation to preserve free-tier quota.
- [x] Verified Supabase session role (`profiles.role`) is the sole source of authority; chat claims and spoofed JSON body fields are ignored.
- [x] Cashier requests for Admin-only data (unit costs, COGS, revenue, profit/loss, audit logs, global markup rules) are refused, while Admin requests for the same data succeed.
- [x] Post-response output sanitizer prevents accidental leakage of `GEMINI_API_KEY`, Google API keys (`AIza...`), Supabase service tokens, or policy delimiters.

## 3. Compatibility & Non-Functional Requirements
- [x] Backward-compatible `POST /api/ai/chat` HTTP `200` `{ reply, roleScope }` response contract — zero breaking changes to `AiAssistantWidget`.
- [x] Zero database schema migrations required.
- [x] Zero hardcoded colors / UI regressions (no UI styling changes needed; Markdown refusal renders with existing SWIFT design tokens in `ChatMarkdown`).
- [x] Red-team test suite covers >= 12 (target 20+) adversarial prompts with 100% refusal rate plus legitimate in-scope regression tests with 0% false positives.
