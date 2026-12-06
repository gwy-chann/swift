# Requirements Quality Checklist: SIAA-132

## Functional Completeness
- [x] Admin sales summary tool (`get_sales_summary`) aggregates transaction count, `totalDue` per `paymentMethod`, `vatableSales`, `vatAmount`, and `taxExemptSales`.
- [x] Admin pricing rules tool (`get_pricing_rules`) returns `retailMarkup`, `wholesaleMarkup`, `aftermarketMarkup`, `hourlyLaborRate`, and `updatedAt`.
- [x] Admin audit log tool (`get_pricing_and_rate_audit_logs`) queries `pricing_rules_audit_logs` and `service_rate_audit_logs` with bounded limits.
- [x] Admin active staff shifts tool (`get_staff_shifts`) queries `staff_shifts` (supporting `status = 'on_shift'`) returning `staffName`, `terminalId`, `clockIn`, `clockOut`, `durationSeconds`, `breakDurationSeconds`, and `status`.
- [x] Admin staff directory tool (`get_staff_directory`) returns `fullName`, `employeeId`, `role`, `status` with strict PII exclusion (zero `email`, PIN, or password hashes).
- [x] Cashier-scoped receipt lookup (`get_receipt_details`) enforces `cashierId === context.userId` server-side for cashiers while allowing store-wide lookup for admins.
- [x] Self-scoped shift lookup (`get_my_shifts`) enforces `profileId === context.userId` server-side.

## Security & RBAC Invariants
- [x] Admin-only tools are NEVER present in `getGeminiToolDeclarations("cashier")`.
- [x] Direct calls to Admin-only tools with `roleScope: "cashier"` throw `ReadOnlyViolationError`.
- [x] Cashier queries for store-wide revenue, wholesale markups, or other staff shifts are politely refused by guardrails and system instructions.
- [x] Zero Prisma write methods, raw SQL calls, transactions, or mutating Server Action imports in `lib/ai/**`.
- [x] Empty/missing `userId` fails closed with `ReadOnlyViolationError` on self-scoped tools.

## Timezone & Operational Accuracy
- [x] `"today"` date range filtering uses `Asia/Manila` (`UTC+8`) boundaries independent of host server timezone.
- [x] Tool responses format timestamps unambiguously in `Asia/Manila` (`+08:00`) and cap payloads within `AI_CHAT_LIMITS.MAX_TOOL_PAYLOAD_BYTES`.

## UI / Design Tokens & Accessibility
- [x] N/A (Backend read-only AI tool layer & guardrails; zero UI component changes, preserving existing SWIFT design tokens and WCAG 2.1 AA chat drawer compliance).
