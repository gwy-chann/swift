# Data Model: SIAA-121 VAT Recording & Integration

**Feature**: SIAA-121 VAT recording in transactions and integration into reports & analytics  
**Branch**: `feat/SIAA-121-vat-recording-transactions-reports-analytics`  
**Date**: 2026-12-01  

---

## 1. Relational Entities (PostgreSQL / Supabase)

### Table: `public.transactions`

```sql
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS vatable_sales NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (vatable_sales >= 0),
  ADD COLUMN IF NOT EXISTS vat_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (vat_amount >= 0),
  ADD COLUMN IF NOT EXISTS tax_exempt_sales NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (tax_exempt_sales >= 0);

COMMENT ON COLUMN public.transactions.vatable_sales IS 'Net sales subject to 12% standard Value Added Tax';
COMMENT ON COLUMN public.transactions.vat_amount IS '12% Value Added Tax output amount collected';
COMMENT ON COLUMN public.transactions.tax_exempt_sales IS 'Sales exempt from VAT (e.g. Senior Citizen or PWD)';
```

---

## 2. Prisma ORM Entity (`prisma/schema.prisma`)

```prisma
model Transaction {
  id             String            @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  receiptNumber  String            @unique @map("receipt_number")
  cashierId      String?           @map("cashier_id") @db.Uuid
  cashierName    String            @map("cashier_name")
  pricingMode    String            @map("pricing_mode")
  subtotal       Decimal           @db.Decimal(10, 2)
  discountType   String?           @map("discount_type")
  discountRate   Decimal           @default(0.0000) @map("discount_rate") @db.Decimal(5, 4)
  discountAmount Decimal           @default(0.00) @map("discount_amount") @db.Decimal(10, 2)
  totalDue       Decimal           @map("total_due") @db.Decimal(10, 2)
  cashTendered   Decimal           @map("cash_tendered") @db.Decimal(10, 2)
  changeDue      Decimal           @default(0.00) @map("change_due") @db.Decimal(10, 2)
  paymentMethod  String            @default("Cash") @map("payment_method")
  vatableSales   Decimal           @default(0.00) @map("vatable_sales") @db.Decimal(10, 2)
  vatAmount      Decimal           @default(0.00) @map("vat_amount") @db.Decimal(10, 2)
  taxExemptSales Decimal           @default(0.00) @map("tax_exempt_sales") @db.Decimal(10, 2)
  createdAt      DateTime          @default(now()) @map("created_at") @db.Timestamptz(6)

  items          TransactionItem[]

  @@map("transactions")
}
```

---

## 3. Domain Model & DTOs (`lib/types/transaction.ts`)

```typescript
export interface VatBreakdown {
  vatableSales: number;
  vatAmount: number;
  taxExemptSales: number;
  vatRate: number; // default 0.12
}

export interface DbTransaction {
  id?: string;
  receipt_number: string;
  cashier_id?: string | null;
  cashier_name: string;
  pricing_mode: PricingMode;
  subtotal: number;
  discount_type?: TransactionDiscountType | null;
  discount_rate: number;
  discount_amount: number;
  total_due: number;
  cash_tendered: number;
  change_due: number;
  payment_method: TransactionPaymentMethod;
  vatable_sales?: number;
  vat_amount?: number;
  tax_exempt_sales?: number;
  technician_notes?: string | null;
  created_at?: string;
  items?: DbTransactionItem[];
}

export interface ThermalReceiptData {
  id: string;
  receiptNumber: string;
  timestamp: string;
  cashierName: string;
  pricingMode: PricingMode;
  items: ThermalReceiptItem[];
  technicianNotes?: string | null;
  subtotal: number;
  discountType?: string | null;
  discountRate: number;
  discountAmount: number;
  vatableSales?: number;
  vatAmount?: number;
  taxExemptSales?: number;
  totalDue: number;
  cashTendered: number;
  changeDue: number;
  paymentMethod: TransactionPaymentMethod;
}
```

---

## 4. Analytics Data Model (`lib/types/analytics.ts`)

```typescript
export interface CategoryPnlItem {
  category: string;
  units_sold: number;
  gross_revenue: number;
  vatable_sales?: number;
  vat_amount?: number;
  tax_exempt_sales?: number;
  cogs: number;
  net_profit: number;
  margin_pct: number;
}

export interface CategoryPnlSummary {
  total_units_sold: number;
  total_gross_revenue: number;
  total_vatable_sales?: number;
  total_vat_collected?: number;
  total_tax_exempt_sales?: number;
  total_cogs: number;
  total_net_profit: number;
  overall_margin_pct: number;
}
```
