# Data Model & DTOs: SIAA-132

## 1. Prisma Read Models Mapped

| Prisma Model | Table | Allowed Roles | Exposed Fields | Excluded / Sensitive Fields |
| --- | --- | --- | --- | --- |
| `Transaction` | `transactions` | `admin` (all), `cashier` (own `cashierId`) | `receiptNumber`, `cashierName`, `pricingMode`, `subtotal`, `discountType`, `discountAmount`, `totalDue`, `paymentMethod`, `vatableSales`, `vatAmount`, `taxExemptSales`, `createdAt` | None beyond non-self rows for `cashier` |
| `TransactionItem` | `transaction_items` | `admin` (all), `cashier` (via own `Transaction`) | `itemType`, `itemSkuOrCode`, `itemName`, `unitPrice`, `quantity`, `subtotal`, `bay`, `shelfLocation` | — |
| `PricingRules` | `pricing_rules` | `admin` only | `retailMarkup`, `wholesaleMarkup`, `aftermarketMarkup`, `hourlyLaborRate`, `updatedAt` | `updatedBy` UUID |
| `PricingRulesAuditLog` | `pricing_rules_audit_logs` | `admin` only | `userName`, `oldRetailMarkup`, `newRetailMarkup`, `oldWholesaleMarkup`, `newWholesaleMarkup`, `oldAftermarketMarkup`, `newAftermarketMarkup`, `oldHourlyLaborRate`, `newHourlyLaborRate`, `reason`, `createdAt` | `changedBy` UUID |
| `ServiceRateAuditLog` | `service_rate_audit_logs` | `admin` only | `serviceCode`, `service.name`, `oldRate`, `newRate`, `reason`, `userName`, `createdAt` | `serviceId` internal UUID |
| `StaffShift` | `staff_shifts` | `admin` (all), `cashier` (own `profileId`) | `staffName`, `terminalId`, `clockIn`, `clockOut`, `durationSeconds`, `breakDurationSeconds`, `status` | `profileId` UUID in output |
| `Profile` | `profiles` | `admin` only | `fullName`, `employeeId`, `role`, `status` | **`email`**, `permissions`, any auth/PIN/password fields |

## 2. Manila Date Range Value Object

```ts
export type ManilaDatePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "this_month"
  | "custom";

export interface ManilaDateRange {
  preset: ManilaDatePreset;
  timezone: "Asia/Manila";
  startDateManila: string; // YYYY-MM-DD
  endDateManila: string;   // YYYY-MM-DD
  startUtc: Date;          // inclusive gte
  endUtc: Date;            // inclusive lte
}
```

## 3. Tool Result DTOs

- `SalesSummaryResult`: `{ timezone, range, currency: "PHP", transactionCount, totals: { subtotal, discountAmount, totalDue, vatableSales, vatAmount, taxExemptSales }, byPaymentMethod: Array<{ paymentMethod, transactionCount, totalDue, vatableSales, vatAmount, taxExemptSales }> }`
- `PricingRulesResult`: `{ found, rules: { retailMarkup, wholesaleMarkup, aftermarketMarkup, hourlyLaborRate, updatedAt } | null }`
- `PricingAndRateAuditLogsResult`: `{ logType, limit, pricingRulesLogs: [...], serviceRateLogs: [...] }`
- `StaffShiftsResult`: `{ timezone, scope: "all" | "self", statusFilter, count, shifts: [...] }`
- `StaffDirectoryResult`: `{ count, staff: Array<{ fullName, employeeId, role, status }> }`
- `ReceiptDetailsResult`: `{ scope: "all" | "self", found, count, receipts: [...] }`
