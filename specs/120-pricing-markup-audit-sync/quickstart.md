# Quickstart & Verification Guide: SIAA-120

## 1. Automated Verification
Run the targeted test suite:
```bash
npm test lib/admin/__tests__/global-markup-configuration.test.ts
npm test lib/admin/__tests__/pricing-audit-actions.test.ts
npm run typecheck
```

## 2. Interactive Verification Walkthrough
1. **Verify Markup Persistence**:
   - Navigate to `/admin/rates`.
   - Update Standard Retail Markup from 35% to 38%, Wholesale to 20%, Aftermarket to 45%.
   - Enter audit reason: "Supplier price revision Q4".
   - Click "Save Markup Rules".
   - Hard refresh the browser (`Ctrl+F5`). Verify the inputs display 38%, 20%, and 45%.
2. **Verify Hourly Benchmark Input Synchronization**:
   - On `/admin/rates`, observe both the KPI card (top right) and the "Shop Base Hourly Rate" input.
   - Both must match the active rate.
   - Update rate from ₱450.00 to ₱500.00 and click "Save Benchmark".
   - Verify input text box stays at ₱500.00.
3. **Verify Audit Log Visibility**:
   - Navigate to `/admin/logs`.
   - Switch to the "Pricing & Labor Rates Audit" tab.
   - Verify the recent adjustment is displayed with timestamp, old/new values, and reason.
