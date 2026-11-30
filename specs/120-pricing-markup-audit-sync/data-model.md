# Data Model: SIAA-120 Pricing & Markup Sync & Audit Trail

## 1. Relational Entities (PostgreSQL / Supabase)

### Table: `public.pricing_rules` (Singleton, ID = 1)
```sql
CREATE TABLE IF NOT EXISTS public.pricing_rules (
    id BIGINT PRIMARY KEY DEFAULT 1,
    retail_markup NUMERIC(5, 2) NOT NULL DEFAULT 35.00 CHECK (retail_markup > 0 AND retail_markup <= 200),
    wholesale_markup NUMERIC(5, 2) NOT NULL DEFAULT 18.00 CHECK (wholesale_markup > 0 AND wholesale_markup <= 200),
    aftermarket_markup NUMERIC(5, 2) NOT NULL DEFAULT 40.00 CHECK (aftermarket_markup > 0 AND aftermarket_markup <= 200),
    hourly_labor_rate NUMERIC(10, 2) NOT NULL DEFAULT 450.00 CHECK (hourly_labor_rate >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);
```

### Table: `public.pricing_rules_audit_logs` (Immutable Ledger)
```sql
CREATE TABLE IF NOT EXISTS public.pricing_rules_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    old_retail_markup NUMERIC(5, 2) NOT NULL,
    new_retail_markup NUMERIC(5, 2) NOT NULL,
    old_wholesale_markup NUMERIC(5, 2) NOT NULL,
    new_wholesale_markup NUMERIC(5, 2) NOT NULL,
    old_aftermarket_markup NUMERIC(5, 2) NOT NULL,
    new_aftermarket_markup NUMERIC(5, 2) NOT NULL,
    old_hourly_labor_rate NUMERIC(10, 2) NOT NULL,
    new_hourly_labor_rate NUMERIC(10, 2) NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

## 2. TypeScript Domain Models

### Unified Pricing Audit Item
```typescript
export interface PricingAuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorEmail?: string;
  category: 'MARKUP_RULES' | 'LABOR_BENCHMARK' | 'SERVICE_FLAT_RATE';
  changes: {
    field: string;
    oldValue: string;
    newValue: string;
  }[];
  reason: string;
}
```
