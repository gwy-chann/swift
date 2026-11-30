# Research & Architecture Decisions: SIAA-120

## 1. Technical Context & Stack Constraints
- **Framework**: Next.js 15 (App Router, Server Actions, React 19).
- **Database / Backend**: Supabase PostgreSQL (Realtime CDC, RLS policies, immutable audit triggers).
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`), semantic theme design tokens (`bg-bg-surface`, `text-text-primary`, `border-border`, etc. Zero arbitrary hardcoded colors).
- **State Management**: Server Actions + optimistic state + Supabase Realtime broadcast channels (`public:pricing_rules`).

## 2. Decision Log

### Decision 1: Query Active DB Record before applying Partial Updates
- **Problem**: `updatePricingRulesAction` in `lib/admin/pricing-actions.ts` merges partial updates with `memoryPricingRules` (`...MOCK_PRICING_RULES`). In Next.js serverless/action executions, this in-memory object reverts to hardcoded mock defaults (35%, 18%, 40%, 450). When saving *only* `hourlyLaborRate`, `retail_markup`, `wholesale_markup`, and `aftermarket_markup` get overwritten with 35, 18, and 40!
- **Solution**: In `updatePricingRulesAction`, call `await getPricingRulesAction()` or query `pricing_rules` row 1 with `createAdminClient()` first. Merge updates over the freshly retrieved database row. This ensures unmodified fields retain their current persisted values.

### Decision 2: Reactive Synchronization in HourlyBenchmarkCard
- **Problem**: `HourlyBenchmarkCard` initializes `const [baseRate, setBaseRate] = useState(initialHourlyRate)` and `inputRate` once on mount. When `AdminRatesPage` asynchronously fetches the active rate from Supabase, `initialHourlyRate` prop changes, but `HourlyBenchmarkCard` never syncs.
- **Solution**: Add an explicit sync block:
  ```tsx
  const [prevPropRate, setPrevPropRate] = useState(initialHourlyRate);
  if (initialHourlyRate !== prevPropRate) {
    setPrevPropRate(initialHourlyRate);
    setBaseRate(initialHourlyRate);
    setInputRate(initialHourlyRate.toString());
  }
  ```
  This follows React 19 recommended pattern for adjusting state from props during rendering without extra `useEffect` delay or flicker.

### Decision 3: Audit Logs Navigation & Panel Unification on `/admin/logs`
- **Problem**: `/admin/logs` only mounts `StockAuditPanel` (SIAA-65). `pricing_rules_audit_logs` and `service_rate_audit_logs` exist in the database, but have no UI in the Admin Portal.
- **Solution**:
  1. Create a server action `getPricingAuditLogsAction()` in `lib/admin/pricing-actions.ts` that retrieves the recent audit records from `public.pricing_rules_audit_logs` and `public.service_rate_audit_logs`.
  2. Implement `PricingAuditPanel` in `components/admin/logs/pricing-audit-panel.tsx` following SWIFT design tokens, displaying:
     - Timestamp
     - User / Admin identity
     - Category (Markup Rule vs Labor Benchmark vs Service Flat Rate)
     - Old Value $\rightarrow$ New Value
     - Reason tag
  3. Update `app/admin/logs/page.tsx` with a clean tab switcher (`Stock Adjustments` vs `Pricing & Labor Rates`).
