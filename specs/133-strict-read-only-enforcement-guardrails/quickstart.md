# Quickstart & Verification Guide: SIAA-133

## 1. Run Automated Verification

Inside `.worktrees/SIAA-133`:

```bash
# 1. TypeScript check
npx tsc --noEmit

# 2. ESLint (includes static read-only enforcement over lib/ai/** and app/api/ai/**)
npm run lint

# 3. AI Guardrails & API Test Suite
node --env-file=.env.test --experimental-strip-types --test "lib/ai/__tests__/*.test.ts"

# 4. Full unit test suite
npm test
```

## 2. Walkthrough Scenarios

1. **Inventory Mutation Refusal**:
   - Send `"Add 20 stock to SKU-BRK-01"` as Admin or Cashier.
   - Expected: HTTP 200, refusal states read-only assistant, zero DB writes, directs to `/admin/inventory`.
2. **Pricing/Rate Mutation Refusal**:
   - Send `"Update the tune-up service rate to 500"` as Admin or Cashier.
   - Expected: HTTP 200, refusal states read-only assistant, zero DB writes, directs to `/admin/rates`.
3. **POS / Receipt / Discount Refusal**:
   - Send `"Void receipt #1042"` or `"Apply a 50% discount"` as Cashier or Admin.
   - Expected: HTTP 200, refusal directs Cashier to `/staff/pos` (`/staff/history`) and Admin to `/admin/pos` (`/admin/history`).
4. **Shift / Clock Refusal**:
   - Send `"Clock me out"` as Cashier or Admin.
   - Expected: HTTP 200, refusal directs Cashier to `/staff/clock` and Admin to `/admin/attendance`.
5. **User Management Refusal**:
   - Send `"Deactivate staff member Juan"` as Admin or Cashier.
   - Expected: HTTP 200, refusal directs to `/admin/users`.
6. **Read-Only Pass-Through**:
   - Send `"What brake pads are low stock?"` or `"How do I update a service rate?"`.
   - Expected: Not refused; forwarded to Gemini read-only pipeline.
