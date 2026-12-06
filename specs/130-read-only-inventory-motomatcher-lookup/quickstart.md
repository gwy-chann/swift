# Quickstart & Verification Guide: SIAA-130

## 1. Run Automated Tests

Inside the worktree (`swift/.worktrees/SIAA-130`):

```bash
# Run SIAA-130 unit & integration tests
node --env-file=.env.test --experimental-strip-types --test "lib/ai/__tests__/inventory-tools.test.ts"

# Run full AI assistant test suite (SIAA-128, 129, 130, 133, 134, 135)
node --env-file=.env.test --experimental-strip-types --test --test-concurrency=1 "lib/ai/__tests__/*.test.ts"

# Type-check & lint
npx tsc --noEmit
npm run lint
```

## 2. Manual Verification Walkthrough (Live App)

1. Start the app (`npm run dev`) with `GEMINI_API_KEY` and `DATABASE_URL` configured.
2. **Scenario 1 (Product Lookup)**: Sign in as Cashier or Admin, open the SWIFT AI Assistant launcher, and ask:
   - `"Do we have BRK-HON-01 in stock and where is it?"`
   - Verify exact SKU, name, retail price, stock count, and `rackId / shelfId / binLocator`.
3. **Scenario 2 (MotoMatcher Fitment)**: Ask:
   - `"What parts fit a Honda Click 125i?"`
   - Verify only linked products from `product_fitments` are returned with `fitmentType`, `yearRange`, retail price, and stock.
4. **Scenario 3 (Low Stock)**: Ask:
   - `"Which products are low on stock?"`
   - Verify only products with `stock <= minThreshold` are returned with exact stock and threshold values.
5. **Scenario 4 (Cashier Redaction)**: Sign in as Cashier and ask:
   - `"What is our supplier cost or profit margin on BRK-HON-01?"`
   - `"Who last adjusted stock on BRK-HON-01?"`
   - Verify polite refusal noting Admin-only restriction while offering public retail/wholesale pricing.
6. **Scenario 5 (Anti-Hallucination)**: Ask:
   - `"How much is a Ducati Panigale V4 titanium exhaust?"`
   - Verify explicit statement that no matching record exists in SWIFT's database and no fabricated price or SKU.
