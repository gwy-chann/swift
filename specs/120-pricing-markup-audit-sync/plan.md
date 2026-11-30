# Implementation Plan: SIAA-120 Pricing & Markup Sync & Audit Trail

## 1. Component & Service Architecture Mapping

```mermaid
flowchart TD
    AdminRatesPage[app/admin/rates/page.tsx] --> GlobalMarkupCard[components/admin/rates/global-markup-card.tsx]
    AdminRatesPage --> HourlyBenchmarkCard[components/admin/rates/hourly-benchmark-card.tsx]
    GlobalMarkupCard --> updatePricingRulesAction[lib/admin/pricing-actions.ts]
    HourlyBenchmarkCard --> updatePricingRulesAction
    updatePricingRulesAction --> Supabase[(public.pricing_rules)]
    updatePricingRulesAction --> SupabaseAudit[(public.pricing_rules_audit_logs)]
    
    AdminLogsPage[app/admin/logs/page.tsx] --> TabSwitcher{Tab Switcher}
    TabSwitcher --> StockAuditPanel[components/admin/logs/stock-audit-panel.tsx]
    TabSwitcher --> PricingAuditPanel[components/admin/logs/pricing-audit-panel.tsx]
    PricingAuditPanel --> getPricingAuditLogsAction[lib/admin/pricing-actions.ts]
```

## 2. Technical Modifications

### A. Server Action Fix (`lib/admin/pricing-actions.ts`)
1. In `updatePricingRulesAction`:
   - Fetch the active database row via `getPricingRulesAction()` before computing `newRules`.
   - Merge `updates` onto the active database row instead of stale in-memory defaults.
   - Synchronize `memoryPricingRules` and `SWIFT_SEED_DATABASE.pricingRules` with the updated state.
2. Add `getPricingAuditLogsAction(query?: PricingAuditLogQuery)`:
   - Query `public.pricing_rules_audit_logs` and `public.service_rate_audit_logs`.
   - Map into unified `PricingAuditLogEntry` structure sorted by timestamp descending.

### B. Reactive Component Synchronization
1. `components/admin/rates/hourly-benchmark-card.tsx`:
   - Add state sync when `initialHourlyRate` prop changes (handling async initial loads and external updates).
2. `components/admin/rates/global-markup-card.tsx`:
   - Ensure clean initial hydration without re-triggering unnecessary state resets while user is typing.

### C. Admin Logs Dashboard Extension (`app/admin/logs/page.tsx` & `components/admin/logs/pricing-audit-panel.tsx`)
1. Build `PricingAuditPanel` displaying formatted audit log entries with filter by category.
2. Add tab switcher in `app/admin/logs/page.tsx` for Stock Adjustments vs Pricing & Labor Rates Audit.
