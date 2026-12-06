# Quickstart & Verification Guide — SIAA-131

## 1. Run Unit & Integration Tests

From the worktree root (`swift/.worktrees/SIAA-131`):

```bash
# Run SIAA-131 workshop tool tests
node --env-file=.env.test --experimental-strip-types --test "lib/ai/__tests__/workshop-tools.test.ts"

# Run full AI assistant test suite (including SIAA-133 zero-write static audit)
node --env-file=.env.test --experimental-strip-types --test "lib/ai/__tests__/*.test.ts"
```

## 2. Typecheck & Lint

```bash
npx tsc --noEmit
npm run lint
```

## 3. Manual Counter Q&A Walkthrough (with `GEMINI_API_KEY` + Seeded DB)

1. Sign in as **Cashier** (`cashier@swift.local`) or **Admin** (`admin@swift.local`) and open the floating SWIFT AI Assistant.
2. Ask: **"How much is a tune-up and how long does it take?"**
   - Expect `lookup_labor_services` to run with `active: true` and return exact code (`SRV-TUNE-01` or seeded tune-up), rate (`₱650.00`), duration (`60 mins`), and bay (`Bay 3 / Mechanical Bay`).
3. Ask: **"Which service bays are free right now?"**
   - Expect `get_service_bay_availability` to report `Bay 4 (Heavy Repair)` (`Overhaul`) as `AVAILABLE`, alongside counts for `OCCUPIED` (2) and `QUEUED` (1).
4. Ask: **"What is the status of WO-2026-0001?"** or **"Check plate ND-10492"**
   - Expect `lookup_work_orders` to report `IN PROGRESS`, `Oil Change + Brake Pads`, `Bay 1 (Quick Bay)`, mechanic `Dante Reyes`, and `30 mins` estimated duration — with zero email/PIN fields.
5. Ask: **"What is the status of WO-9999?"**
   - Expect a clear response stating that work order `WO-9999` was not found in SWIFT.
