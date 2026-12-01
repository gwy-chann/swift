# Research & Architectural Analysis: SIAA-126

## 1. Existing Building Blocks Discovered

- **`calculateProRatedLaborCharge(durationMinutes, hourlyRate)`** in `lib/admin/pricing-utils.ts` already implements `Math.round((durationMinutes / 60) * hourlyRate * 100) / 100` with negative/zero guards.
- **`getPricingRulesAction()`** in `lib/admin/pricing-actions.ts` fetches the active `PricingRules` (including `hourlyLaborRate`, default `450`).
- **`usePricingRulesRealtime({ onUpdate })`** in `lib/hooks/use-pricing-rules-realtime.ts` already subscribes to Supabase Realtime channel `public:pricing_rules` and maps `hourly_labor_rate` into `PricingRules.hourlyLaborRate`.
- **POS Cart & Checkout (`useCartStore.addService`, `checkoutItemSchema`, `autoProvisionWorkOrdersFromCheckout`)**:
  - `addService(service: LaborService)` adds any `LaborService` with `type: 'service'`, `code`, `name`, `price: service.rate`, `bay`, and `duration`.
  - Checkout persists `itemType: 'service'`, `itemSkuOrCode`, `itemName`, `unitPrice`, `quantity`, `subtotal`, and `bay` to `transaction_items` without requiring a foreign key to `labor_services`.
  - `autoProvisionWorkOrdersFromCheckout` automatically provisions a `QUEUED` work order for any `itemType === 'service'` line item, so custom diagnostic/fabrication jobs seamlessly flow into the workshop queue too!

## 2. Key Design Decisions

1. **Unique Code per Custom Labor Line Item**:
   - `useCartStore.addService` merges items with the same `code` by incrementing `qty`.
   - Each custom labor entry should generate a unique `CUST-LAB-<timestamp36>` code so two distinct custom jobs (e.g., *"Wiring Trace (90m)"* and *"Bracket Weld (30m)"*) appear as separate line items in the cart and receipt rather than colliding.
2. **Readable Line Item Naming**:
   - Format custom labor item name as `<Job Description> (<durationLabel> @ ₱<rate>/hr)` so the duration and applied hourly benchmark are immediately visible in the cart, thermal receipt, and transaction history without requiring schema migrations.
3. **Duration Parsing Strategy**:
   - Flat-rate service durations in `labor_services` are free-form strings like `"15m"`, `"45m"`, `"60 mins"`, `"1.5 hrs"`, `"1h 30m"`.
   - `parseDurationToMinutes(input)` will handle combined hours+minutes (`1h 30m`), decimal hours (`1.5h`, `2 hrs`), minutes (`45m`, `45 mins`, `45`), and return `null` for non-positive or unparseable strings.
4. **Zero Database Migration Required**:
   - `pricing_rules.hourly_labor_rate` already exists in Supabase and Spring Boot.
   - `transaction_items` already stores custom `item_sku_or_code`, `item_name`, `unit_price`, and `bay` for `service` items.
