# Data Model & Projection Spec: SIAA-130

## 1. Source Prisma Models (Read-Only)

No database schema migrations are required. All tools read strictly from existing PostgreSQL tables via Prisma:

| Prisma Model | Table | Access Roles | Sensitive Fields |
|---|---|---|---|
| `Product` | `products` | `admin`, `cashier` | `cost` (**Admin-only**; stripped from Cashier `select`) |
| `MotorcycleModel` | `motorcycle_models` | `admin`, `cashier` | None |
| `ProductFitment` | `product_fitments` | `admin`, `cashier` | None (joins `Product` with role-scoped projection) |
| `StockAdjustmentLog` | `stock_adjustment_logs` | `admin` **ONLY** | Entire table is Admin-only |

## 2. Role-Scoped Prisma Projections

### Cashier `Product` Select (`CASHIER_PRODUCT_SELECT`)
```ts
{
  sku: true,
  name: true,
  category: true,
  brand: true,
  model: true,
  oem: true,
  stock: true,
  minThreshold: true,
  retail: true,
  wholesale: true,
  location: true,
  rackId: true,
  shelfId: true,
  binLocator: true,
  description: true,
}
```
> **Invariant**: `cost` key MUST NOT exist on `CASHIER_PRODUCT_SELECT` (not even `cost: false`).

### Admin `Product` Select (`ADMIN_PRODUCT_SELECT`)
```ts
{
  ...CASHIER_PRODUCT_SELECT,
  cost: true,
}
```

### `StockAdjustmentLog` Select (`ADMIN_STOCK_ADJUSTMENT_SELECT`)
```ts
{
  sku: true,
  adjustmentType: true,
  quantityDelta: true,
  previousStock: true,
  newStock: true,
  reason: true,
  userName: true,
  createdAt: true,
}
```

## 3. Normalized Output DTOs

### `InventoryProductDto`
- `sku: string`
- `name: string`
- `category: string`
- `brand: string`
- `model: string`
- `oem: boolean`
- `stock: number`
- `minThreshold: number`
- `isLowStock: boolean` (`stock <= minThreshold`)
- `isOutOfStock: boolean` (`stock === 0`)
- `retail: number` (normalized from Prisma `Decimal`)
- `wholesale: number` (normalized from Prisma `Decimal`)
- `cost?: number` (present **ONLY** when `roleScope === "admin"`)
- `location: string | null`
- `rackId: string | null`
- `shelfId: string | null`
- `binLocator: string | null`
- `formattedBinLocation: string | null` (e.g., `"R2 / S1 / B4"` or fallback to `location`)
- `description: string | null`

### `MotoMatcherFitmentDto`
- `motorcycle`: `{ make, model, displacementCc, yearStart, yearEnd, category }`
- `fitmentType: string`
- `yearRange: string | null`
- `notes: string | null`
- `product`: `InventoryProductDto` (with `cost` omitted for `cashier`)

### `StockAdjustmentLogDto` (Admin-only)
- `sku: string`
- `adjustmentType: string`
- `quantityDelta: number`
- `previousStock: number`
- `newStock: number`
- `reason: string`
- `userName: string`
- `createdAt: string` (ISO-8601)
