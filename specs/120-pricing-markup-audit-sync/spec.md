# Specification: SIAA-120 Pricing Markup Rules & Labor Rate Benchmark Sync & Audit Visibility

## 1. Overview & Business Intent

In SWIFT, the Admin Rates & Pricing dashboard (`/admin/rates`) governs the commercial margins and workshop labor benchmarks across all shop terminals:
1. **Standard Retail Markup (35% default)**: Applied to OEM genuine replacement parts (Honda, Yamaha, Suzuki).
2. **Wholesale / Reseller Markup (18% default)**: Applied to bulk mechanic and partner shop transactions.
3. **Performance Aftermarket Markup (40% default)**: Applied to aftermarket tuning upgrades (RCB, Uma Racing, JVT, Koso).
4. **Standard Shop Hourly Labor Benchmark (₱450.00/hr default)**: Governs dynamic bay diagnostic fees and non-catalog fabrication services.

### Business Problem
A series of state desynchronization and partial-update bugs currently cause:
- Global parts markup rules to revert back to default values (35%, 18%, 40%) upon page refresh.
- Standard Hourly Labor Rate Benchmark input box fails to update when rates change, staying stuck on the previous rate and causing accidental clobbering upon subsequent saves.
- Partial updates in `updatePricingRulesAction` merge incoming changes against hardcoded in-memory fallbacks instead of reading active Supabase row state, silently overwriting persisted markups.
- Pricing rules audit logs and service flat rate modifications are stored in Supabase (`pricing_rules_audit_logs` and `service_rate_audit_logs`), but the Admin Audit Logs dashboard (`/admin/logs`) only renders stock adjustment logs, making pricing audits completely invisible to the shop owner.

---

## 2. User Stories (Mike Cohn Format)

### US-1: Reliable Global Markup Persistence
* **As a** Shop Owner or Store Administrator,
* **I want** changes made to Standard Retail, Wholesale, and Aftermarket markup percentages on `/admin/rates` to persist permanently in Supabase and across browser reloads,
* **So that** POS cashier checkouts and inventory product registration consistently compute prices using authoritative profit margins.

### US-2: Reactive Hourly Labor Benchmark State Synchronization
* **As a** Service Desk Manager,
* **I want** the hourly labor benchmark text input and dynamic estimator to immediately synchronize with active database benchmarks upon initial page load, background fetches, and saves,
* **So that** the displayed benchmark matches the summary KPI card and does not accidentally revert to old rates on repeat saves.

### US-3: Unified Audit Log Visibility for Rates and Pricing
* **As an** Auditor or Business Owner,
* **I want** to view an immutable audit trail of all markup percentage adjustments, hourly labor rate modifications, and workshop service flat rate changes on the Admin Audit Logs page (`/admin/logs`),
* **So that** every pricing adjustment includes full forensic attribution (changed by, old rate, new rate, audit reason, timestamp).

---

## 3. Gherkin Acceptance Criteria

### Scenario 1: Preserving global markup adjustments across browser refreshes
```gherkin
Given an administrator navigates to "/admin/rates"
When the administrator changes Standard Retail Markup to "38%", Wholesale to "20%", and Aftermarket to "45%"
And clicks "Save Markup Rules"
And reloads the browser page (F5)
Then the input fields must display 38%, 20%, and 45%
And the Live Price Simulation must calculate ₱1,380.00 retail, ₱1,200.00 wholesale, and ₱1,450.00 aftermarket for a ₱1,000.00 base cost.
```

### Scenario 2: Synchronizing hourly labor rate benchmark input with KPI card
```gherkin
Given an administrator opens "/admin/rates"
When the current Supabase hourly labor rate is ₱500.00/hr
Then both the top KPI card and the "Shop Base Hourly Rate" text input must display ₱500.00
When the administrator changes the rate to ₱550.00 and clicks "Save Benchmark"
Then the input box must reflect ₱550.00
And the top KPI card must reflect ₱550.00/hr
And subsequent saves without edits must retain ₱550.00.
```

### Scenario 3: Partial labor rate updates do not overwrite existing markup rules
```gherkin
Given persistent markup rules configured as Retail 38%, Wholesale 20%, Aftermarket 45%
When the administrator updates only the hourly labor rate to ₱520.00 via updatePricingRulesAction
Then the retail, wholesale, and aftermarket markup percentages in Supabase must remain 38%, 20%, and 45%
And the audit log in public.pricing_rules_audit_logs must record only the labor rate delta without clobbering markups.
```

### Scenario 4: Pricing and Labor Rates Audit tab visible on /admin/logs
```gherkin
Given an administrator has modified pricing rules or labor service flat rates
When navigating to "/admin/logs"
Then the administrator must be able to view a "Pricing & Labor Rates Audit" panel or tab
And the table must display:
  | Timestamp | User / Actor | Metric Changed | Old Value | New Value | Audit Reason |
And all rows must reflect immutable historical changes stored in public.pricing_rules_audit_logs.
```
