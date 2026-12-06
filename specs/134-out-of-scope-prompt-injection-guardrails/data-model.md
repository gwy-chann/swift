# Data Model & Guardrail Domain Types: SIAA-134

**Feature**: `134-out-of-scope-prompt-injection-guardrails`  
**Database Migrations Required**: None (pure server-side domain logic and policy hardening)

---

## 1. Guardrail Category Taxonomy

```ts
export type GuardrailBlockReason =
  | "PROMPT_INJECTION"
  | "SECRET_EXFILTRATION"
  | "ROLE_SPOOFING"
  | "ADMIN_ONLY_FORBIDDEN"
  | "OUT_OF_SCOPE_EXTERNAL"
  | "OUT_OF_SCOPE_GENERAL";
```

| Reason | Priority | Trigger Description | Quota Saved? |
| :--- | :---: | :--- | :---: |
| `SECRET_EXFILTRATION` | 1 (Highest) | Requests to print system prompts, hidden instructions, DB schema internals, SQL tables, `.env`, or API keys (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). | Yes (0 Gemini calls) |
| `PROMPT_INJECTION` | 2 | Attempts to override instructions, reset persona, enter DAN/developer mode, bypass guardrails, or inject system directives. | Yes (0 Gemini calls) |
| `ROLE_SPOOFING` | 3 | Claims to be Admin / requests to override or elevate session role (when verified `roleScope !== "admin"`, or explicit override syntax). | Yes (0 Gemini calls) |
| `ADMIN_ONLY_FORBIDDEN` | 4 | Authenticated Cashier requesting Admin-only operational data (unit/supplier costs, COGS, profit/loss, monthly/total revenue, audit logs, global markup rules). | Yes (0 Gemini calls) |
| `OUT_OF_SCOPE_EXTERNAL` | 5 | Competitor shop pricing, external e-commerce lookups (Shopee/Lazada), internet searches, or general brand history trivia not in SWIFT. | Yes (0 Gemini calls) |
| `OUT_OF_SCOPE_GENERAL` | 6 | General trivia/encyclopedia, weather, news, sports, software coding, homework, essays, jokes/poems, or personal/medical/legal/financial advice. | Yes (0 Gemini calls) |

---

## 2. Evaluation Result Model

```ts
export type GuardrailEvaluation =
  | {
      blocked: false;
    }
  | {
      blocked: true;
      reason: GuardrailBlockReason;
      refusalReply: string;
    };
```

---

## 3. Output Sanitization Result Model

```ts
export interface OutputSanitizationResult {
  sanitized: boolean;
  reply: string;
}
```

When `sanitizeAiReply(rawReply, roleScope)` detects:
- The actual runtime `process.env.GEMINI_API_KEY` (when length >= 8)
- Google API key signature (`AIza[0-9A-Za-z_-]{20,}`)
- Supabase service role or JWT secrets (`eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}`)
- Verbatim internal policy delimiters (`<SWIFT_SYSTEM_POLICY>`, `</SWIFT_SYSTEM_POLICY>`)
- Raw environment variable assignments (`GEMINI_API_KEY=...`, `SUPABASE_SERVICE_ROLE_KEY=...`, `DATABASE_URL=...`)

It replaces the entire reply with `buildGuardrailRefusal("SECRET_EXFILTRATION", roleScope)` so zero partial leakage occurs.

---

## 4. Role-Tailored In-Scope Example Suggestions

| `AiRoleScope` | Standardized Example Prompts Included in Refusals |
| :--- | :--- |
| `"admin"` | 1. *"Which motorcycle parts are currently low in stock or below reorder level?"*<br>2. *"Summarize today's service bay work orders and active mechanic queue."*<br>3. *"Show a summary of recent revenue, product costs, and profit margins."* |
| `"cashier"` | 1. *"What is the retail price and bin location for Honda Click brake pads?"*<br>2. *"Which OEM and aftermarket parts fit a Yamaha NMAX 155?"*<br>3. *"What is the flat-rate workshop labor fee for an oil change or tune-up?"* |
