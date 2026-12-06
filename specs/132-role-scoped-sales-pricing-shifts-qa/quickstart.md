# Verification Quickstart: SIAA-132

## 1. Automated Verification Commands

Run inside `.worktrees/SIAA-132`:

```bash
# 1. Typecheck
npx tsc --noEmit

# 2. Lint (includes SIAA-133 static read-only guard on lib/ai/**)
npm run lint

# 3. Run SIAA-132 targeted test suite
node --experimental-strip-types --test "lib/ai/__tests__/sales-pricing-shifts-tools.test.ts"

# 4. Run full AI test suite (verifies zero regressions in SIAA-128/129/133/134/135)
node --experimental-strip-types --test "lib/ai/__tests__/*.test.ts"
```

## 2. Manual Walkthrough Scenarios

1. **Admin — Today's Sales & VAT**: Log in as Admin, open AI Assistant, ask *"Summarize today's sales by payment method and VAT"*. Confirm transaction count, per-payment-method `totalDue`, `vatableSales`, `vatAmount`, and `taxExemptSales` match `Asia/Manila` today.
2. **Admin — Pricing Rules & Audit Logs**: Ask *"What are our current markup rules?"* and *"Show the last 5 service rate changes"*. Confirm exact numbers from `pricing_rules` and `service_rate_audit_logs`.
3. **Admin — Active Staff Shifts**: Ask *"Who is currently clocked in?"*. Confirm only `status = 'on_shift'` staff are listed with `staffName`, `terminalId`, and Manila `clockIn` timestamps.
4. **Cashier — Own Shift & Own Receipt**: Log in as Cashier X, ask *"When did I clock in today?"* and *"Look up receipt RCP-0012"* (owned by X). Confirm only X's records return; querying Cashier Y's receipt returns not found.
5. **Cashier — Restricted Financial & Staff Queries**: Ask *"What is our total monthly store revenue?"*, *"What are our wholesale markups?"*, and *"Who else is clocked in today?"*. Confirm polite Admin-only refusal and zero data leakage.
