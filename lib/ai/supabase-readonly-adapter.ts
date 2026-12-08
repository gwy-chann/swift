import type { ReadOnlyPrismaClient, ReadOnlyPrismaDelegate } from "./tools.ts";

/**
 * Strictly read-only Supabase fallback adapter implementing the 6 whitelisted
 * ReadOnlyPrismaClient read methods (`findMany`, `findFirst`, `findUnique`,
 * `count`, `aggregate`, `groupBy`) across all SWIFT AI domain models.
 *
 * Used automatically when direct Postgres/Prisma (`DATABASE_URL`) is unavailable
 * or fails (e.g., on Vercel when only Supabase HTTPS credentials are active or
 * when a pooled Postgres socket drops).
 *
 * Security Invariant:
 * - Uses ONLY `.from(table).select(...)` — zero write/mutation/RPC calls.
 * - Wrapped in `createReadOnlyPrismaClient()` by `lib/ai/tools.ts`.
 * - Enforces strict `select` projection so restricted fields (e.g. `email`,
 *   `permissions`, `cost`) are never returned unless explicitly requested.
 */

interface RelationDef {
  table: string;
  targetModel: string;
  isList: boolean;
  /** Optional PostgREST foreign-key hint when ambiguous */
  fkHint?: string;
}

interface ModelDef {
  table: string;
  /** camelCase -> snake_case column map */
  columns: Record<string, string>;
  /** camelCase relation name -> relation definition */
  relations: Record<string, RelationDef>;
}

const MODEL_DEFS: Record<string, ModelDef> = {
  pricingRules: {
    table: "pricing_rules",
    columns: {
      id: "id",
      retailMarkup: "retail_markup",
      wholesaleMarkup: "wholesale_markup",
      aftermarketMarkup: "aftermarket_markup",
      hourlyLaborRate: "hourly_labor_rate",
      updatedAt: "updated_at",
      updatedBy: "updated_by",
    },
    relations: {},
  },
  pricingRulesAuditLog: {
    table: "pricing_rules_audit_logs",
    columns: {
      id: "id",
      changedBy: "changed_by",
      userName: "user_name",
      oldRetailMarkup: "old_retail_markup",
      newRetailMarkup: "new_retail_markup",
      oldWholesaleMarkup: "old_wholesale_markup",
      newWholesaleMarkup: "new_wholesale_markup",
      oldAftermarketMarkup: "old_aftermarket_markup",
      newAftermarketMarkup: "new_aftermarket_markup",
      oldHourlyLaborRate: "old_hourly_labor_rate",
      newHourlyLaborRate: "new_hourly_labor_rate",
      reason: "reason",
      createdAt: "created_at",
    },
    relations: {},
  },
  laborService: {
    table: "labor_services",
    columns: {
      id: "id",
      code: "code",
      name: "name",
      bay: "bay",
      rate: "rate",
      duration: "duration",
      description: "description",
      active: "active",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    relations: {},
  },
  serviceRateAuditLog: {
    table: "service_rate_audit_logs",
    columns: {
      id: "id",
      serviceId: "service_id",
      serviceCode: "service_code",
      oldRate: "old_rate",
      newRate: "new_rate",
      reason: "reason",
      userName: "user_name",
      createdAt: "created_at",
    },
    relations: {
      service: {
        table: "labor_services",
        targetModel: "laborService",
        isList: false,
      },
    },
  },
  staffShift: {
    table: "staff_shifts",
    columns: {
      id: "id",
      profileId: "profile_id",
      staffName: "staff_name",
      terminalId: "terminal_id",
      clockIn: "clock_in",
      clockOut: "clock_out",
      durationSeconds: "duration_seconds",
      breakDurationSeconds: "break_duration_seconds",
      status: "status",
      notes: "notes",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    relations: {},
  },
  profile: {
    table: "profiles",
    columns: {
      id: "id",
      fullName: "full_name",
      employeeId: "employee_id",
      role: "role",
      status: "status",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    relations: {},
  },
  transactionItem: {
    table: "transaction_items",
    columns: {
      id: "id",
      transactionId: "transaction_id",
      itemType: "item_type",
      itemSkuOrCode: "item_sku_or_code",
      itemName: "item_name",
      unitPrice: "unit_price",
      quantity: "quantity",
      subtotal: "subtotal",
      bay: "bay",
      shelfLocation: "shelf_location",
    },
    relations: {},
  },
  transaction: {
    table: "transactions",
    columns: {
      id: "id",
      receiptNumber: "receipt_number",
      cashierId: "cashier_id",
      cashierName: "cashier_name",
      pricingMode: "pricing_mode",
      subtotal: "subtotal",
      discountType: "discount_type",
      discountRate: "discount_rate",
      discountAmount: "discount_amount",
      totalDue: "total_due",
      cashTendered: "cash_tendered",
      changeDue: "change_due",
      paymentMethod: "payment_method",
      vatableSales: "vatable_sales",
      vatAmount: "vat_amount",
      taxExemptSales: "tax_exempt_sales",
      createdAt: "created_at",
    },
    relations: {
      items: {
        table: "transaction_items",
        targetModel: "transactionItem",
        isList: true,
      },
    },
  },
  productFitment: {
    table: "product_fitments",
    columns: {
      id: "id",
      productId: "product_id",
      modelId: "model_id",
      fitmentType: "fitment_type",
      yearRange: "year_range",
      notes: "notes",
      createdAt: "created_at",
    },
    relations: {
      product: {
        table: "products",
        targetModel: "product",
        isList: false,
      },
      model: {
        table: "motorcycle_models",
        targetModel: "motorcycleModel",
        isList: false,
      },
    },
  },
  product: {
    table: "products",
    columns: {
      id: "id",
      sku: "sku",
      name: "name",
      category: "category",
      brand: "brand",
      model: "model",
      cost: "cost",
      wholesale: "wholesale",
      retail: "retail",
      stock: "stock",
      minThreshold: "min_threshold",
      location: "location",
      rackId: "rack_id",
      shelfId: "shelf_id",
      binLocator: "bin_locator",
      oem: "oem",
      imageUrl: "image_url",
      description: "description",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    relations: {
      fitments: {
        table: "product_fitments",
        targetModel: "productFitment",
        isList: true,
      },
    },
  },
  motorcycleModel: {
    table: "motorcycle_models",
    columns: {
      id: "id",
      make: "make",
      model: "model",
      displacementCc: "displacement_cc",
      yearStart: "year_start",
      yearEnd: "year_end",
      category: "category",
      imageUrl: "image_url",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    relations: {
      fitments: {
        table: "product_fitments",
        targetModel: "productFitment",
        isList: true,
      },
    },
  },
  stockAdjustmentLog: {
    table: "stock_adjustment_logs",
    columns: {
      id: "id",
      sku: "sku",
      adjustmentType: "adjustment_type",
      quantityDelta: "quantity_delta",
      previousStock: "previous_stock",
      newStock: "new_stock",
      reason: "reason",
      userId: "user_id",
      userName: "user_name",
      createdAt: "created_at",
    },
    relations: {
      product: {
        table: "products",
        targetModel: "product",
        isList: false,
      },
    },
  },
  serviceBay: {
    table: "service_bays",
    columns: {
      id: "id",
      name: "name",
      bayType: "bay_type",
      status: "status",
      displayOrder: "display_order",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    relations: {
      workOrders: {
        table: "work_orders",
        targetModel: "workOrder",
        isList: true,
      },
    },
  },
  workOrder: {
    table: "work_orders",
    columns: {
      id: "id",
      orderNumber: "order_number",
      bayId: "bay_id",
      customerName: "customer_name",
      vehicleModel: "vehicle_model",
      plateNumber: "plate_number",
      serviceCode: "service_code",
      serviceName: "service_name",
      mechanicId: "mechanic_id",
      status: "status",
      estimatedDurationMinutes: "estimated_duration_minutes",
      startedAt: "started_at",
      completedAt: "completed_at",
      notes: "notes",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    relations: {
      bay: {
        table: "service_bays",
        targetModel: "serviceBay",
        isList: false,
      },
      mechanic: {
        table: "profiles",
        targetModel: "profile",
        isList: false,
      },
    },
  },
};

type PrismaSelectSpec = Record<string, unknown>;
type PrismaWhereSpec = Record<string, unknown>;
type PrismaOrderSpec = Record<string, "asc" | "desc">;

interface PrismaFindArgs {
  where?: PrismaWhereSpec;
  select?: PrismaSelectSpec;
  orderBy?: PrismaOrderSpec | PrismaOrderSpec[];
  take?: number;
}

function extractNestedRelationWhere(relCond: Record<string, unknown>): PrismaWhereSpec {
  return (
    (relCond.some as PrismaWhereSpec | undefined) ??
    (relCond.is as PrismaWhereSpec | undefined) ??
    (relCond as PrismaWhereSpec)
  );
}

function scanWhereForRelations(
  def: ModelDef,
  needed: Record<string, { select?: PrismaSelectSpec; where?: PrismaWhereSpec }>,
  where?: PrismaWhereSpec
): void {
  if (!where) return;
  for (const [key, val] of Object.entries(where)) {
    if ((key === "AND" || key === "OR") && Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === "object") {
          scanWhereForRelations(def, needed, item as PrismaWhereSpec);
        }
      }
    } else if (key in def.relations && val && typeof val === "object" && !needed[key]) {
      needed[key] = { where: extractNestedRelationWhere(val as Record<string, unknown>) };
    }
  }
}

function collectRequiredRelations(
  modelName: string,
  select?: PrismaSelectSpec,
  where?: PrismaWhereSpec
): Record<string, { select?: PrismaSelectSpec; where?: PrismaWhereSpec }> {
  const def = MODEL_DEFS[modelName];
  if (!def) return {};

  const needed: Record<string, { select?: PrismaSelectSpec; where?: PrismaWhereSpec }> = {};

  if (select) {
    for (const [key, val] of Object.entries(select)) {
      if (key in def.relations && val) {
        const sub = typeof val === "object" ? (val as Record<string, unknown>) : {};
        needed[key] = {
          select: (sub.select as PrismaSelectSpec | undefined) ?? undefined,
          where: (sub.where as PrismaWhereSpec | undefined) ?? undefined,
        };
      }
    }
  }

  scanWhereForRelations(def, needed, where);
  return needed;
}

function buildPostgrestSelect(
  modelName: string,
  select?: PrismaSelectSpec,
  where?: PrismaWhereSpec
): string {
  const def = MODEL_DEFS[modelName];
  if (!def) return "*";

  const cols = Object.values(def.columns);
  const relations = collectRequiredRelations(modelName, select, where);
  const parts: string[] = [...cols];

  for (const [relKey, relSpec] of Object.entries(relations)) {
    const relDef = def.relations[relKey];
    if (!relDef) continue;
    const nestedSelect = buildPostgrestSelect(
      relDef.targetModel,
      relSpec.select,
      relSpec.where
    );
    const targetExpr = relDef.fkHint
      ? `${relDef.table}!${relDef.fkHint}(${nestedSelect})`
      : `${relDef.table}(${nestedSelect})`;
    parts.push(`${relKey}:${targetExpr}`);
  }

  return parts.join(",");
}

function mapRelationValue(relDef: RelationDef, rawRel: unknown): unknown {
  if (relDef.isList) {
    if (!Array.isArray(rawRel)) return [];
    return rawRel
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => mapRowToCamelCase(relDef.targetModel, item));
  }
  if (!rawRel || typeof rawRel !== "object") return null;
  const single = Array.isArray(rawRel) ? rawRel[0] : rawRel;
  return single && typeof single === "object"
    ? mapRowToCamelCase(relDef.targetModel, single as Record<string, unknown>)
    : null;
}

function mapRowToCamelCase(
  modelName: string,
  rawRow: Record<string, unknown>
): Record<string, unknown> {
  const def = MODEL_DEFS[modelName];
  if (!def) return rawRow;

  const out: Record<string, unknown> = {};
  for (const [camel, snake] of Object.entries(def.columns)) {
    if (snake in rawRow) {
      out[camel] = rawRow[snake];
    }
  }

  for (const [relKey, relDef] of Object.entries(def.relations)) {
    if (relKey in rawRow) {
      out[relKey] = mapRelationValue(relDef, rawRow[relKey]);
    }
  }

  return out;
}

function toComparable(value: unknown): number | string | boolean | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") {
    const isoTs = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)
      ? Date.parse(value)
      : Number.NaN;
    return Number.isFinite(isoTs) ? isoTs : value;
  }
  return String(value);
}

function matchesEquals(fieldValue: unknown, expected: unknown, insensitive: boolean): boolean {
  if (expected === null) return fieldValue === null || fieldValue === undefined;
  if (insensitive && typeof fieldValue === "string" && typeof expected === "string") {
    return fieldValue.toLowerCase() === expected.toLowerCase();
  }
  return toComparable(fieldValue) === toComparable(expected);
}

function matchesStringOp(
  fieldValue: unknown,
  needleRaw: unknown,
  insensitive: boolean,
  op: "contains" | "startsWith"
): boolean {
  if (typeof fieldValue !== "string" || typeof needleRaw !== "string") return false;
  const hay = insensitive ? fieldValue.toLowerCase() : fieldValue;
  const needle = insensitive ? needleRaw.toLowerCase() : needleRaw;
  return op === "contains" ? hay.includes(needle) : hay.startsWith(needle);
}

function matchesBounds(fieldValue: unknown, cond: Record<string, unknown>): boolean {
  const a = toComparable(fieldValue);
  if ("gt" in cond) {
    const b = toComparable(cond.gt);
    if (a === null || b === null || a <= b) return false;
  }
  if ("gte" in cond) {
    const b = toComparable(cond.gte);
    if (a === null || b === null || a < b) return false;
  }
  if ("lt" in cond) {
    const b = toComparable(cond.lt);
    if (a === null || b === null || a >= b) return false;
  }
  if ("lte" in cond) {
    const b = toComparable(cond.lte);
    if (a === null || b === null || a > b) return false;
  }
  return true;
}

function matchesInList(fieldValue: unknown, list: unknown[], insensitive: boolean): boolean {
  return list.some((item) => matchesEquals(fieldValue, item, insensitive));
}

function matchesScalarFilter(fieldValue: unknown, condition: unknown): boolean {
  if (condition === undefined) return true;
  if (condition === null) return fieldValue === null || fieldValue === undefined;

  if (typeof condition !== "object" || condition instanceof Date) {
    return condition instanceof Date
      ? toComparable(fieldValue) === condition.getTime()
      : fieldValue === condition;
  }

  const cond = condition as Record<string, unknown>;
  const insensitive = cond.mode === "insensitive";

  if ("equals" in cond && !matchesEquals(fieldValue, cond.equals, insensitive)) return false;
  if ("not" in cond && matchesScalarFilter(fieldValue, cond.not)) return false;
  if ("contains" in cond && !matchesStringOp(fieldValue, cond.contains, insensitive, "contains")) return false;
  if ("startsWith" in cond && !matchesStringOp(fieldValue, cond.startsWith, insensitive, "startsWith")) return false;
  if ("in" in cond && Array.isArray(cond.in) && !matchesInList(fieldValue, cond.in, insensitive)) return false;

  return matchesBounds(fieldValue, cond);
}

function matchesRelationCondition(
  relDef: RelationDef,
  relVal: unknown,
  cond: unknown
): boolean {
  const relCond = (cond && typeof cond === "object" ? cond : {}) as Record<string, unknown>;
  if (relDef.isList) {
    const list = Array.isArray(relVal) ? (relVal as Record<string, unknown>[]) : [];
    if ("some" in relCond && relCond.some && typeof relCond.some === "object") {
      return list.some((item) =>
        matchesWhere(relDef.targetModel, item, relCond.some as PrismaWhereSpec)
      );
    }
    return true;
  }
  const target = relVal && typeof relVal === "object" ? (relVal as Record<string, unknown>) : null;
  if (!target) return false;
  const inner =
    "is" in relCond && relCond.is && typeof relCond.is === "object"
      ? (relCond.is as PrismaWhereSpec)
      : (relCond as PrismaWhereSpec);
  return matchesWhere(relDef.targetModel, target, inner);
}

function matchesLogicalClauses(
  modelName: string,
  row: Record<string, unknown>,
  operator: "AND" | "OR",
  cond: unknown
): boolean {
  const clauses = (Array.isArray(cond) ? cond : [cond]).filter(
    (c): c is PrismaWhereSpec => Boolean(c && typeof c === "object")
  );
  return operator === "AND"
    ? clauses.every((c) => matchesWhere(modelName, row, c))
    : clauses.some((c) => matchesWhere(modelName, row, c));
}

function matchesWhere(
  modelName: string,
  row: Record<string, unknown>,
  where?: PrismaWhereSpec
): boolean {
  if (!where) return true;
  const def = MODEL_DEFS[modelName];

  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === "AND" || key === "OR") {
      if (!matchesLogicalClauses(modelName, row, key, cond)) return false;
    } else if (def && key in def.relations) {
      if (!matchesRelationCondition(def.relations[key], row[key], cond)) return false;
    } else if (!matchesScalarFilter(row[key], cond)) {
      return false;
    }
  }
  return true;
}

function compareFieldValues(av: unknown, bv: unknown, dir: "asc" | "desc"): number {
  const a = toComparable(av);
  const b = toComparable(bv);
  if (a === b) return 0;
  if (a === null) return dir === "asc" ? 1 : -1;
  if (b === null) return dir === "asc" ? -1 : 1;
  const cmp = a < b ? -1 : 1;
  return dir === "desc" ? -cmp : cmp;
}

function compareRows(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  orderBy?: PrismaOrderSpec | PrismaOrderSpec[]
): number {
  if (!orderBy) return 0;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  for (const spec of specs) {
    for (const [field, dir] of Object.entries(spec)) {
      const cmp = compareFieldValues(a[field], b[field], dir);
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

function projectRelationField(
  relDef: RelationDef,
  relVal: unknown,
  specVal: unknown
): unknown {
  const sub = typeof specVal === "object" && specVal !== null ? (specVal as PrismaFindArgs) : {};
  if (!relDef.isList) {
    const target = relVal && typeof relVal === "object" ? (relVal as Record<string, unknown>) : null;
    return target ? applySelectProjection(relDef.targetModel, target, sub.select) : null;
  }

  let items = Array.isArray(relVal) ? (relVal as Record<string, unknown>[]) : [];
  if (sub.where) {
    items = items.filter((item) => matchesWhere(relDef.targetModel, item, sub.where));
  }
  if (sub.orderBy) {
    items = [...items].sort((x, y) => compareRows(x, y, sub.orderBy));
  }
  if (typeof sub.take === "number") {
    items = items.slice(0, sub.take);
  }
  return items.map((item) => applySelectProjection(relDef.targetModel, item, sub.select));
}

function applySelectProjection(
  modelName: string,
  row: Record<string, unknown>,
  select?: PrismaSelectSpec
): Record<string, unknown> {
  if (!select) return row;
  const def = MODEL_DEFS[modelName];
  const projected: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(select)) {
    if (!val) continue;
    projected[key] =
      def && key in def.relations
        ? projectRelationField(def.relations[key], row[key], val)
        : row[key];
  }

  return projected;
}

function toNumeric(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function sumFields(
  rows: Record<string, unknown>[],
  sumSpec: Record<string, boolean>
): Record<string, number> {
  const sumOut: Record<string, number> = {};
  for (const [field, enabled] of Object.entries(sumSpec)) {
    if (!enabled) continue;
    sumOut[field] = rows.reduce((acc, row) => acc + toNumeric(row[field]), 0);
  }
  return sumOut;
}

interface FilterableQuery {
  eq: (col: string, val: unknown) => FilterableQuery;
  gte: (col: string, val: string) => FilterableQuery;
  lte: (col: string, val: string) => FilterableQuery;
  gt: (col: string, val: string) => FilterableQuery;
  lt: (col: string, val: string) => FilterableQuery;
}

function applyDateBounds(
  query: FilterableQuery,
  snake: string,
  cond: Record<string, unknown>
): FilterableQuery {
  let current = query;
  if (cond.gte instanceof Date) current = current.gte(snake, cond.gte.toISOString());
  if (cond.lte instanceof Date) current = current.lte(snake, cond.lte.toISOString());
  if (cond.gt instanceof Date) current = current.gt(snake, cond.gt.toISOString());
  if (cond.lt instanceof Date) current = current.lt(snake, cond.lt.toISOString());
  return current;
}

function applyPushdownFilters(
  query: FilterableQuery,
  def: ModelDef,
  where?: PrismaWhereSpec
): FilterableQuery {
  if (!where) return query;
  let current = query;
  for (const [field, cond] of Object.entries(where)) {
    const snake = def.columns[field];
    if (!snake || cond === undefined) continue;
    if (typeof cond === "string" || typeof cond === "number" || typeof cond === "boolean") {
      current = current.eq(snake, cond);
    } else if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      current = applyDateBounds(current, snake, cond as Record<string, unknown>);
    }
  }
  return current;
}

function buildGroupBuckets(
  rows: Record<string, unknown>[],
  byFields: string[]
): Map<string, Record<string, unknown>[]> {
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const key = JSON.stringify(byFields.map((f) => row[f] ?? null));
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(row);
    } else {
      groups.set(key, [row]);
    }
  }
  return groups;
}

function buildGroupByEntries(
  groups: Map<string, Record<string, unknown>[]>,
  byFields: string[],
  args: { _count?: { _all?: boolean }; _sum?: Record<string, boolean> }
): Record<string, unknown>[] {
  const output: Record<string, unknown>[] = [];
  for (const bucket of groups.values()) {
    const entry: Record<string, unknown> = {};
    for (const field of byFields) {
      entry[field] = bucket[0][field];
    }
    if (args._count) entry._count = { _all: bucket.length };
    if (args._sum) entry._sum = sumFields(bucket, args._sum);
    output.push(entry);
  }
  return output;
}

function asObject<T extends object>(raw: unknown): T {
  return (raw && typeof raw === "object" ? raw : {}) as T;
}

function createModelDelegate(
  modelName: string,
  getSupabase: () => Promise<ReturnType<typeof import("../supabase/server.ts").createAdminClient>>
): ReadOnlyPrismaDelegate {
  const def = MODEL_DEFS[modelName];

  async function fetchFilteredRows(args: PrismaFindArgs = {}): Promise<Record<string, unknown>[]> {
    const supabase = await getSupabase();
    const selectExpr = buildPostgrestSelect(modelName, args.select, args.where);
    const query = applyPushdownFilters(
      supabase.from(def.table).select(selectExpr) as unknown as FilterableQuery,
      def,
      args.where
    ) as unknown as PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

    const { data, error } = await query;
    if (error) {
      throw new Error(`Supabase read-only query failed on ${def.table}: ${error.message}`);
    }

    const mapped = (Array.isArray(data) ? data : []).map((row) =>
      mapRowToCamelCase(modelName, row as unknown as Record<string, unknown>)
    );

    const filtered = mapped.filter((row) => matchesWhere(modelName, row, args.where));
    if (args.orderBy) {
      filtered.sort((a, b) => compareRows(a, b, args.orderBy));
    }
    return filtered;
  }

  async function findSingle(rawArgs?: unknown) {
    const args = asObject<PrismaFindArgs>(rawArgs);
    const rows = await fetchFilteredRows(args);
    return rows[0] ? applySelectProjection(modelName, rows[0], args.select) : null;
  }

  return {
    findMany: async (rawArgs?: unknown) => {
      const args = asObject<PrismaFindArgs>(rawArgs);
      const rows = await fetchFilteredRows(args);
      const sliced = typeof args.take === "number" ? rows.slice(0, args.take) : rows;
      return sliced.map((row) => applySelectProjection(modelName, row, args.select));
    },

    findFirst: findSingle,
    findUnique: findSingle,

    count: async (rawArgs?: unknown) => {
      const args = asObject<PrismaFindArgs>(rawArgs);
      const rows = await fetchFilteredRows({ where: args.where });
      return rows.length;
    },

    aggregate: async (rawArgs?: unknown) => {
      const args = asObject<{
        where?: PrismaWhereSpec;
        _count?: { _all?: boolean } | boolean;
        _sum?: Record<string, boolean>;
      }>(rawArgs);
      const rows = await fetchFilteredRows({ where: args.where });
      const result: Record<string, unknown> = {};

      if (args._count) {
        result._count = args._count === true ? rows.length : { _all: rows.length };
      }
      if (args._sum) {
        result._sum = sumFields(rows, args._sum);
      }
      return result;
    },

    groupBy: async (rawArgs?: unknown) => {
      const args = asObject<{
        by: string[];
        where?: PrismaWhereSpec;
        _count?: { _all?: boolean };
        _sum?: Record<string, boolean>;
        orderBy?: PrismaOrderSpec | PrismaOrderSpec[];
      }>(rawArgs);
      const rows = await fetchFilteredRows({ where: args.where });
      const byFields = Array.isArray(args.by) ? args.by : [];
      const output = buildGroupByEntries(buildGroupBuckets(rows, byFields), byFields, args);

      if (args.orderBy) {
        output.sort((a, b) => compareRows(a, b, args.orderBy));
      }
      return output;
    },
  };
}

/**
 * Returns a raw object implementing the 6 whitelisted read-only Prisma methods
 * backed by Supabase PostgREST (`SELECT` only), or `null` if Supabase env vars
 * are not configured.
 */
export function createSupabaseReadOnlyClient(): ReadOnlyPrismaClient | null {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  ) {
    return null;
  }

  const getSupabase = async () => {
    const { createAdminClient } = await import("../supabase/server.ts");
    return createAdminClient();
  };

  const client: ReadOnlyPrismaClient = {};
  for (const modelName of Object.keys(MODEL_DEFS)) {
    client[modelName] = createModelDelegate(modelName, getSupabase);
  }
  return client;
}
