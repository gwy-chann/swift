# Data Model & Domain Contracts: SIAA-126

## 1. Existing Persisted Entities (Reused — No Schema Changes)

### `pricing_rules` (Supabase / Postgres)
- `id`: `integer` (PK, `1`)
- `hourly_labor_rate`: `numeric(10, 2)` (default `450.00`) — source of truth for shop hourly labor benchmark.

### `transaction_items` (Supabase / Postgres)
- `item_type`: `'service'`
- `item_sku_or_code`: `string` — e.g. `CUST-LAB-M4K9P2`
- `item_name`: `string` — e.g. `Electrical Wiring Trace (90m @ ₱450.00/hr)`
- `unit_price`: `number` — pro-rated charge (e.g. `675.00`)
- `quantity`: `1`
- `subtotal`: `number` — `675.00`
- `bay`: `string` — e.g. `Bay 3 / Mechanical Bay`

## 2. New Domain DTOs

### `CustomLaborInput`
```ts
export interface CustomLaborInput {
  description: string;       // Required, 2-120 chars
  durationMinutes: number;   // Required integer, 1-1440
  bay: string;               // Required, e.g. "Bay 3 / Mechanical Bay"
}
```

### `BenchmarkSuggestion`
```ts
export interface BenchmarkSuggestion {
  minutes: number;
  hourlyRate: number;
  suggestedFee: number;
  formattedDuration: string; // e.g. "45m" or "1h 30m"
}
```
