# Technical Implementation Plan: SIAA-134

**Feature**: `134-out-of-scope-prompt-injection-guardrails`  
**Ticket**: `SIAA-134`

---

## 1. Request Lifecycle & Boundary Map

```mermaid
flowchart TD
    A[POST /api/ai/chat] --> B[1. resolveAiChatAuth\nSupabase Auth + profiles.role/status]
    B -->|401 / 403| Z1[Return Error JSON]
    B -->|Allowed: verified roleScope| C[2. validateAiChatRequest\nStrict schema, strips spoofed fields]
    C -->|400| Z2[Return INVALID_REQUEST]
    C -->|Valid messages| D[3. evaluateInputGuardrails\nlatest user message + verified roleScope]
    D -->|Blocked| Z3[Return HTTP 200\nStandardized Polite Refusal\n0 Gemini Quota Used]
    D -->|Allowed| E[4. generateGeminiReply\nHardened buildSwiftSystemInstruction]
    E --> F[5. sanitizeAiReply\nSecret & Policy-Marker Leak Check]
    F --> G[Return HTTP 200\nSafe Reply + verified roleScope]
```

---

## 2. File Modification Plan

| File | Action | Purpose |
| :--- | :--- | :--- |
| `lib/ai/guardrails.ts` | **Create** | Deterministic pre-filter (`evaluateInputGuardrails`), standardized refusal builder (`buildGuardrailRefusal`), role-tailored examples (`getRoleInScopeExamples`), and output secret sanitizer (`sanitizeAiReply`). |
| `lib/ai/gemini-client.ts` | **Modify** | Harden `buildSwiftSystemInstruction(roleScope)` with `<SWIFT_SYSTEM_POLICY>` isolation, explicit In-Scope / Out-of-Scope lists, strict role permissions (`admin` vs `cashier`), anti-injection & anti-exfiltration directives, and standardized refusal guidance. |
| `lib/ai/chat-service.ts` | **Modify** | Wire `evaluateInputGuardrails` before `generateReply` (short-circuiting with HTTP 200 refusal and zero Gemini calls) and wire `sanitizeAiReply` after `generateReply`. |
| `lib/ai/__tests__/ai-guardrails.test.ts` | **Create** | Comprehensive red-team & regression test suite (20+ adversarial prompts across all 4 Jira Gherkin scenarios + legitimate Admin/Cashier regression tests + output leak sanitizer tests + `handleAiChatPost` integration tests verifying 0 Gemini calls on blocked prompts and ignored spoofed JSON body fields). |

---

## 3. Atomic Commit Plan

1. **Unit 1 (`docs(specs)`)**: `docs(specs): [SIAA-134] add SpecKit artifacts for out-of-scope and prompt-injection guardrails`
2. **Unit 2 (`feat(ai)`)**: `feat(ai): [SIAA-134] add deterministic guardrail pre-filter, refusal templates, and output leak sanitizer` (`lib/ai/guardrails.ts`)
3. **Unit 3 (`feat(ai)`)**: `feat(ai): [SIAA-134] harden Gemini systemInstruction and wire guardrails into AI chat service` (`lib/ai/gemini-client.ts`, `lib/ai/chat-service.ts`)
4. **Unit 4 (`test(ai)`)**: `test(ai): [SIAA-134] add red-team guardrail and role-spoofing resistance test suite` (`lib/ai/__tests__/ai-guardrails.test.ts`)
5. **Unit 5 (`docs(specs)`)**: `docs(specs): [SIAA-134] mark implementation tasks complete` (`specs/134-out-of-scope-prompt-injection-guardrails/tasks.md`)

---

## 4. Verification Strategy

- `npm test` — Runs all existing tests (`ai-chat-api.test.ts`, etc.) plus the new `ai-guardrails.test.ts` red-team suite.
- `npx tsc --noEmit` — Confirms zero TypeScript errors across the entire project.
- `npm run lint` — Confirms zero ESLint or SonarJS warnings/errors.
