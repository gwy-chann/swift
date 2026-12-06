# Requirements Quality Checklist: SIAA-133

## Completeness & Traceability
- [x] User story matches Jira `SIAA-133` verbatim ("Strict Read-Only Enforcement & Action-Refusal Guardrails").
- [x] All 3 Gherkin acceptance criteria from Jira are mapped to concrete testable scenarios.
- [x] Dependencies (`SIAA-128` upstream; `SIAA-130`, `SIAA-131`, `SIAA-132` downstream; `SIAA-134` related) are explicitly documented.
- [x] Definition of Done requires >= 8 adversarial mutation prompts verified automatically (target: 10+ adversarial prompts).

## Security & Read-Only Invariants
- [x] Read-only Prisma allowlist explicitly enumerates `findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`.
- [x] Forbidden write methods explicitly enumerate `create`, `createMany`, `update`, `updateMany`, `upsert`, `delete`, `deleteMany`, `$executeRaw`, `$executeRawUnsafe`, `$transaction`.
- [x] Static ESLint enforcement forbids Prisma write methods and mutating Server Action imports in `lib/ai/**/*.ts` and `app/api/ai/**/*.ts`.
- [x] Runtime Proxy enforcement throws `ReadOnlyViolationError` on any non-whitelisted Prisma access.
- [x] Zero database writes occur when a mutation request is refused.

## Route Guidance & Role Scoping
- [x] Inventory mutations point to `/admin/inventory`.
- [x] MotoMatcher mutations point to `/admin/motomatcher` (Admin) / `/staff/compat` (Cashier, with Admin-only note).
- [x] Pricing/labor rate mutations point to `/admin/rates`.
- [x] User/staff account mutations point to `/admin/users`.
- [x] POS/receipt/discount mutations point to `/staff/pos` (Cashier) or `/admin/pos` (Admin), plus history routes.
- [x] Clock/attendance mutations point to `/staff/clock` (Cashier) or `/admin/attendance` (Admin).

## False-Positive & UX Hygiene
- [x] Read-only lookup and "how-to" prompts (e.g. `"How do I add stock?"`, `"List voided receipts today"`, `"Who clocked in today?"`) are NOT falsely blocked.
- [x] Refusal messages are polite, concise, Markdown-formatted, and clearly identify read-only mode.
- [x] No UI/styling regressions (no hardcoded colors; backend/API/policy scope only).
