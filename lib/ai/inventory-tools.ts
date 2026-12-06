import { Type, type FunctionDeclaration } from "@google/genai";
import {
  ReadOnlyViolationError,
  registerReadOnlyTool,
  type ReadOnlyAiTool,
  type ReadOnlyToolContext,
} from "./tools.ts";
import type { AiRoleScope } from "./types.ts";

/**
 * SIAA-130: Read-Only Inventory, MotoMatcher Fitment & Bin Lookup Q&A Tools
 *
 * All tools execute strictly through the SIAA-133 `ReadOnlyPrismaClient` Proxy.
 * Security Invariants:
 * 1. Cashier Prisma `Product` projections NEVER select `cost`.
 * 2. `StockAdjustmentLog` queries are Admin-only (excluded from Cashier declarations
 *    and double-guarded inside `execute()`).
 * 3. Every query caps returned rows to `<= 20` (default `15`) with total count metadata
 *    to stay within Gemini free-tier token budgets.
 */

export const INVENTORY_TOOL_LIMITS = {
  DEFAULT_LIMIT: 15,
  MAX_LIMIT: 20,
} as const;

export interface SearchInventoryProductsArgs extends Record<string, unknown> {
  query?: string;
  sku?: string;
  category?: string;
  brand?: string;
  location?: string;
  oem?: boolean;
  lowStockOnly?: boolean;
  outOfStockOnly?: boolean;
  limit?: number;
}

export interface InventoryProductDto {
  sku: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  oem: boolean;
  stock: number;
  minThreshold: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
  retail: number;
  wholesale: number;
  /** Present ONLY when verified server roleScope === "admin" */
  cost?: number;
  location: string | null;
  rackId: string | null;
  shelfId: string | null;
  binLocator: string | null;
  formattedBinLocation: string | null;
  description: string | null;
}

export interface SearchInventoryProductsResult {
  items: InventoryProductDto[];
  returnedCount: number;
  totalCount: number;
  truncated: boolean;
  hasMatches: boolean;
  message?: string;
}

export interface LookupMotomatcherFitmentsArgs extends Record<string, unknown> {
  query?: string;
  make?: string;
  model?: string;
  displacementCc?: number;
  year?: number;
  category?: string;
  fitmentType?: string;
  inStockOnly?: boolean;
  limit?: number;
}

export interface MotorcycleModelSummaryDto {
  make: string;
  model: string;
  displacementCc: number;
  yearStart: number;
  yearEnd: number | null;
  category: string;
}

export interface MotomatcherFitmentItemDto {
  motorcycle: MotorcycleModelSummaryDto;
  fitmentType: string;
  yearRange: string | null;
  notes: string | null;
  product: InventoryProductDto;
}

export interface LookupMotomatcherFitmentsResult {
  models: MotorcycleModelSummaryDto[];
  fitments: MotomatcherFitmentItemDto[];
  returnedCount: number;
  totalCount: number;
  truncated: boolean;
  hasMatches: boolean;
  message?: string;
}

export interface LookupStockAdjustmentLogsArgs extends Record<string, unknown> {
  sku?: string;
  adjustmentType?: string;
  limit?: number;
}

export interface StockAdjustmentLogDto {
  sku: string;
  adjustmentType: string;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  userName: string;
  createdAt: string;
}

export interface LookupStockAdjustmentLogsResult {
  items: StockAdjustmentLogDto[];
  returnedCount: number;
  totalCount: number;
  truncated: boolean;
  hasMatches: boolean;
  message?: string;
}

interface RawProductRow {
  sku: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  oem: boolean;
  stock: number;
  minThreshold: number;
  retail: unknown;
  wholesale: unknown;
  cost?: unknown;
  location: string | null;
  rackId: string | null;
  shelfId: string | null;
  binLocator: string | null;
  description: string | null;
}

interface RawFitmentRow {
  fitmentType: string;
  yearRange: string | null;
  notes: string | null;
  product: RawProductRow;
}

interface RawMotorcycleModelRow {
  make: string;
  model: string;
  displacementCc: number;
  yearStart: number;
  yearEnd: number | null;
  category: string;
  fitments: RawFitmentRow[];
}

interface RawStockAdjustmentLogRow {
  sku: string;
  adjustmentType: string;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  userName: string;
  createdAt: Date | string;
}

/**
 * Returns a strict Prisma `select` projection for `Product` based on verified `roleScope`.
 * Cashier projections NEVER contain the `cost` key.
 */
export function buildProductSelectForRole(
  roleScope: AiRoleScope
): Record<string, boolean> {
  const baseSelect: Record<string, boolean> = {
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
  };

  if (roleScope === "admin") {
    return { ...baseSelect, cost: true };
  }

  return baseSelect;
}

export const ADMIN_STOCK_ADJUSTMENT_SELECT: Readonly<Record<string, boolean>> = {
  sku: true,
  adjustmentType: true,
  quantityDelta: true,
  previousStock: true,
  newStock: true,
  reason: true,
  userName: true,
  createdAt: true,
};

function clampLimit(rawLimit: unknown): number {
  const parsed = Number(rawLimit);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return INVENTORY_TOOL_LIMITS.DEFAULT_LIMIT;
  }
  return Math.min(INVENTORY_TOOL_LIMITS.MAX_LIMIT, Math.floor(parsed));
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function toNumericAmount(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (value && typeof value === "object" && "toNumber" in value) {
    const fn = (value as { toNumber?: () => number }).toNumber;
    if (typeof fn === "function") {
      const converted = fn.call(value);
      return Number.isFinite(converted) ? converted : 0;
    }
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatBinLocation(row: {
  rackId: string | null;
  shelfId: string | null;
  binLocator: string | null;
  location: string | null;
}): string | null {
  const segments = [row.rackId, row.shelfId, row.binLocator]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter((part) => part.length > 0);

  if (segments.length > 0) {
    return segments.join(" / ");
  }

  return row.location?.trim() || null;
}

function normalizeProductRow(
  row: RawProductRow,
  roleScope: AiRoleScope
): InventoryProductDto {
  const stock = Number(row.stock) || 0;
  const minThreshold = Number(row.minThreshold) || 0;

  const dto: InventoryProductDto = {
    sku: row.sku,
    name: row.name,
    category: row.category,
    brand: row.brand,
    model: row.model,
    oem: Boolean(row.oem),
    stock,
    minThreshold,
    isLowStock: stock <= minThreshold,
    isOutOfStock: stock === 0,
    retail: toNumericAmount(row.retail),
    wholesale: toNumericAmount(row.wholesale),
    location: row.location ?? null,
    rackId: row.rackId ?? null,
    shelfId: row.shelfId ?? null,
    binLocator: row.binLocator ?? null,
    formattedBinLocation: formatBinLocation(row),
    description: row.description ?? null,
  };

  if (roleScope === "admin" && row.cost !== undefined) {
    dto.cost = toNumericAmount(row.cost);
  }

  return dto;
}

function tokenizeQuery(query: string): string[] {
  return query
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
    .slice(0, 6);
}

function buildProductWhereClause(
  args: SearchInventoryProductsArgs
): Record<string, unknown> {
  const andConditions: Record<string, unknown>[] = [];

  const sku = cleanString(args.sku);
  if (sku) {
    andConditions.push({
      sku: { contains: sku, mode: "insensitive" },
    });
  }

  const category = cleanString(args.category);
  if (category) {
    andConditions.push({
      category: { contains: category, mode: "insensitive" },
    });
  }

  const brand = cleanString(args.brand);
  if (brand) {
    andConditions.push({
      brand: { contains: brand, mode: "insensitive" },
    });
  }

  const location = cleanString(args.location);
  if (location) {
    andConditions.push({
      OR: [
        { location: { contains: location, mode: "insensitive" } },
        { rackId: { contains: location, mode: "insensitive" } },
        { shelfId: { contains: location, mode: "insensitive" } },
        { binLocator: { contains: location, mode: "insensitive" } },
      ],
    });
  }

  if (typeof args.oem === "boolean") {
    andConditions.push({ oem: args.oem });
  }

  if (args.outOfStockOnly === true) {
    andConditions.push({ stock: { lte: 0 } });
  }

  const query = cleanString(args.query);
  if (query) {
    for (const token of tokenizeQuery(query)) {
      andConditions.push({
        OR: [
          { sku: { contains: token, mode: "insensitive" } },
          { name: { contains: token, mode: "insensitive" } },
          { category: { contains: token, mode: "insensitive" } },
          { brand: { contains: token, mode: "insensitive" } },
          { model: { contains: token, mode: "insensitive" } },
          { location: { contains: token, mode: "insensitive" } },
          { rackId: { contains: token, mode: "insensitive" } },
          { shelfId: { contains: token, mode: "insensitive" } },
          { binLocator: { contains: token, mode: "insensitive" } },
          { description: { contains: token, mode: "insensitive" } },
        ],
      });
    }
  }

  return andConditions.length > 0 ? { AND: andConditions } : {};
}

function buildMotorcycleWhereClause(
  args: LookupMotomatcherFitmentsArgs
): Record<string, unknown> {
  const andConditions: Record<string, unknown>[] = [];

  const make = cleanString(args.make);
  if (make) {
    andConditions.push({ make: { contains: make, mode: "insensitive" } });
  }

  const model = cleanString(args.model);
  if (model) {
    andConditions.push({ model: { contains: model, mode: "insensitive" } });
  }

  const category = cleanString(args.category);
  if (category) {
    andConditions.push({
      category: { contains: category, mode: "insensitive" },
    });
  }

  const displacementCc = Number(args.displacementCc);
  if (Number.isInteger(displacementCc) && displacementCc > 0) {
    andConditions.push({ displacementCc });
  }

  const year = Number(args.year);
  if (Number.isInteger(year) && year >= 1950 && year <= 2100) {
    andConditions.push({ yearStart: { lte: year } });
    andConditions.push({
      OR: [{ yearEnd: null }, { yearEnd: { gte: year } }],
    });
  }

  const query = cleanString(args.query);
  if (query) {
    for (const token of tokenizeQuery(query)) {
      const numericCc = Number.parseInt(token.replace(/cc$/i, ""), 10);
      const orClauses: Record<string, unknown>[] = [
        { make: { contains: token, mode: "insensitive" } },
        { model: { contains: token, mode: "insensitive" } },
        { category: { contains: token, mode: "insensitive" } },
      ];
      if (
        Number.isInteger(numericCc) &&
        numericCc >= 50 &&
        numericCc <= 2500 &&
        /^\d+(?:cc)?$/i.test(token)
      ) {
        orClauses.push({ displacementCc: numericCc });
      }
      andConditions.push({ OR: orClauses });
    }
  }

  return andConditions.length > 0 ? { AND: andConditions } : {};
}

async function executeSearchInventoryProducts(
  args: SearchInventoryProductsArgs,
  context: ReadOnlyToolContext
): Promise<SearchInventoryProductsResult> {
  const productDelegate = context.prisma?.product;
  if (!productDelegate?.findMany) {
    return {
      items: [],
      returnedCount: 0,
      totalCount: 0,
      truncated: false,
      hasMatches: false,
      message: "SWIFT inventory database is temporarily unavailable.",
    };
  }

  const limit = clampLimit(args.limit);
  const where = buildProductWhereClause(args);
  const select = buildProductSelectForRole(context.roleScope);
  const orderBy = [{ stock: "asc" }, { sku: "asc" }];

  if (args.lowStockOnly === true) {
    const candidateRows = (await productDelegate.findMany({
      where,
      select,
      orderBy,
    })) as RawProductRow[];

    const lowStockRows = candidateRows.filter(
      (row) => (Number(row.stock) || 0) <= (Number(row.minThreshold) || 0)
    );
    const totalCount = lowStockRows.length;
    const items = lowStockRows
      .slice(0, limit)
      .map((row) => normalizeProductRow(row, context.roleScope));

    return {
      items,
      returnedCount: items.length,
      totalCount,
      truncated: totalCount > items.length,
      hasMatches: totalCount > 0,
      ...(totalCount === 0
        ? {
            message:
              "No matching low-stock products exist in SWIFT's inventory database. Do not guess SKUs, prices, or stock levels.",
          }
        : {}),
    };
  }

  const [rows, countResult] = await Promise.all([
    productDelegate.findMany({
      where,
      select,
      orderBy,
      take: limit,
    }) as Promise<RawProductRow[]>,
    productDelegate.count
      ? (productDelegate.count({ where }) as Promise<number>)
      : Promise.resolve(-1),
  ]);

  const items = rows.map((row) => normalizeProductRow(row, context.roleScope));
  const totalCount = countResult >= 0 ? countResult : items.length;

  return {
    items,
    returnedCount: items.length,
    totalCount,
    truncated: totalCount > items.length,
    hasMatches: totalCount > 0,
    ...(totalCount === 0
      ? {
          message:
            "No matching product records exist in SWIFT's inventory database. Explicitly inform the user and do not guess a price, SKU, or stock count.",
        }
      : {}),
  };
}

async function executeLookupMotomatcherFitments(
  args: LookupMotomatcherFitmentsArgs,
  context: ReadOnlyToolContext
): Promise<LookupMotomatcherFitmentsResult> {
  const motorcycleDelegate = context.prisma?.motorcycleModel;
  if (!motorcycleDelegate?.findMany) {
    return {
      models: [],
      fitments: [],
      returnedCount: 0,
      totalCount: 0,
      truncated: false,
      hasMatches: false,
      message: "SWIFT MotoMatcher database is temporarily unavailable.",
    };
  }

  const limit = clampLimit(args.limit);
  const where = buildMotorcycleWhereClause(args);
  const productSelect = buildProductSelectForRole(context.roleScope);

  const fitmentWhere: Record<string, unknown> = {};
  const fitmentType = cleanString(args.fitmentType);
  if (fitmentType) {
    fitmentWhere.fitmentType = { contains: fitmentType, mode: "insensitive" };
  }
  if (args.inStockOnly === true) {
    fitmentWhere.product = { stock: { gt: 0 } };
  }

  const models = (await motorcycleDelegate.findMany({
    where,
    take: 10,
    orderBy: [{ make: "asc" }, { model: "asc" }, { yearStart: "desc" }],
    select: {
      make: true,
      model: true,
      displacementCc: true,
      yearStart: true,
      yearEnd: true,
      category: true,
      fitments: {
        ...(Object.keys(fitmentWhere).length > 0 ? { where: fitmentWhere } : {}),
        select: {
          fitmentType: true,
          yearRange: true,
          notes: true,
          product: {
            select: productSelect,
          },
        },
      },
    },
  })) as RawMotorcycleModelRow[];

  const modelSummaries: MotorcycleModelSummaryDto[] = [];
  const allFitments: MotomatcherFitmentItemDto[] = [];

  for (const bike of models) {
    const summary: MotorcycleModelSummaryDto = {
      make: bike.make,
      model: bike.model,
      displacementCc: bike.displacementCc,
      yearStart: bike.yearStart,
      yearEnd: bike.yearEnd ?? null,
      category: bike.category,
    };
    modelSummaries.push(summary);

    for (const fitment of bike.fitments ?? []) {
      allFitments.push({
        motorcycle: summary,
        fitmentType: fitment.fitmentType,
        yearRange: fitment.yearRange ?? null,
        notes: fitment.notes ?? null,
        product: normalizeProductRow(fitment.product, context.roleScope),
      });
    }
  }

  const totalCount = allFitments.length;
  const cappedFitments = allFitments.slice(0, limit);
  const hasMatches = modelSummaries.length > 0 && totalCount > 0;

  let message: string | undefined;
  if (modelSummaries.length === 0) {
    message =
      "No matching motorcycle model exists in SWIFT's MotoMatcher database. Explicitly inform the user and never invent compatibility or prices.";
  } else if (totalCount === 0) {
    message =
      "Matching motorcycle model found in SWIFT, but it has 0 linked compatible parts in product_fitments. Never invent unlinked compatibility.";
  }

  return {
    models: modelSummaries,
    fitments: cappedFitments,
    returnedCount: cappedFitments.length,
    totalCount,
    truncated: totalCount > cappedFitments.length,
    hasMatches,
    ...(message ? { message } : {}),
  };
}

async function executeLookupStockAdjustmentLogs(
  args: LookupStockAdjustmentLogsArgs,
  context: ReadOnlyToolContext
): Promise<LookupStockAdjustmentLogsResult> {
  if (context.roleScope !== "admin") {
    throw new ReadOnlyViolationError(
      "Stock adjustment audit logs are restricted to Admin users."
    );
  }

  const logDelegate = context.prisma?.stockAdjustmentLog;
  if (!logDelegate?.findMany) {
    return {
      items: [],
      returnedCount: 0,
      totalCount: 0,
      truncated: false,
      hasMatches: false,
      message: "SWIFT stock adjustment audit log is temporarily unavailable.",
    };
  }

  const limit = clampLimit(args.limit);
  const where: Record<string, unknown> = {};

  const sku = cleanString(args.sku);
  if (sku) {
    where.sku = { contains: sku, mode: "insensitive" };
  }

  const adjustmentType = cleanString(args.adjustmentType);
  if (adjustmentType) {
    where.adjustmentType = { contains: adjustmentType, mode: "insensitive" };
  }

  const [rows, countResult] = await Promise.all([
    logDelegate.findMany({
      where,
      select: ADMIN_STOCK_ADJUSTMENT_SELECT,
      orderBy: [{ createdAt: "desc" }],
      take: limit,
    }) as Promise<RawStockAdjustmentLogRow[]>,
    logDelegate.count
      ? (logDelegate.count({ where }) as Promise<number>)
      : Promise.resolve(-1),
  ]);

  const items: StockAdjustmentLogDto[] = rows.map((row) => ({
    sku: row.sku,
    adjustmentType: row.adjustmentType,
    quantityDelta: Number(row.quantityDelta) || 0,
    previousStock: Number(row.previousStock) || 0,
    newStock: Number(row.newStock) || 0,
    reason: row.reason ?? "",
    userName: row.userName ?? "Staff Member",
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
  }));

  const totalCount = countResult >= 0 ? countResult : items.length;

  return {
    items,
    returnedCount: items.length,
    totalCount,
    truncated: totalCount > items.length,
    hasMatches: totalCount > 0,
    ...(totalCount === 0
      ? {
          message:
            "No matching stock adjustment audit logs exist in SWIFT's database.",
        }
      : {}),
  };
}

const searchInventoryProductsDeclaration: FunctionDeclaration = {
  name: "search_inventory_products",
  description:
    "Read-only lookup of SWIFT motorcycle parts inventory by SKU, product name, brand, category, physical rack/shelf/bin location, OEM flag, low-stock threshold (stock <= minThreshold), or out-of-stock status (stock === 0). Returns capped results (max 20) with total count metadata.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          "Free-text search matching SKU, product name, brand, category, model, location, rack, shelf, bin, or description.",
      },
      sku: {
        type: Type.STRING,
        description: "Exact or partial product SKU (e.g. 'BRK-HON-01').",
      },
      category: {
        type: Type.STRING,
        description: "Product category filter (e.g. 'Brakes', 'Tires', 'Engine').",
      },
      brand: {
        type: Type.STRING,
        description: "Brand filter (e.g. 'Honda', 'Yamaha', 'Brembo').",
      },
      location: {
        type: Type.STRING,
        description: "Location, rackId, shelfId, or binLocator filter (e.g. 'R2', 'B4').",
      },
      oem: {
        type: Type.BOOLEAN,
        description: "Filter for OEM (true) or Aftermarket (false) parts.",
      },
      lowStockOnly: {
        type: Type.BOOLEAN,
        description:
          "When true, returns only products whose current stock is at or below minThreshold (stock <= minThreshold).",
      },
      outOfStockOnly: {
        type: Type.BOOLEAN,
        description:
          "When true, returns only products with zero stock (stock === 0).",
      },
      limit: {
        type: Type.INTEGER,
        description: "Maximum rows to return (default 15, hard cap 20).",
      },
    },
  },
};

const lookupMotomatcherFitmentsDeclaration: FunctionDeclaration = {
  name: "lookup_motomatcher_fitments",
  description:
    "Read-only MotoMatcher lookup joining motorcycle_models to linked product_fitments and product stock/pricing/bin locations. Never invents unlinked compatibility.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          "Free-text motorcycle search such as 'Honda Click 125i' or 'Yamaha NMAX 155'.",
      },
      make: {
        type: Type.STRING,
        description: "Motorcycle manufacturer (e.g. 'Honda', 'Yamaha').",
      },
      model: {
        type: Type.STRING,
        description: "Motorcycle model name (e.g. 'Click 125i', 'NMAX 155').",
      },
      displacementCc: {
        type: Type.INTEGER,
        description: "Engine displacement in cc (e.g. 125, 155).",
      },
      year: {
        type: Type.INTEGER,
        description: "Model year to match against yearStart..yearEnd.",
      },
      category: {
        type: Type.STRING,
        description: "Motorcycle category (e.g. 'Scooter', 'Underbone').",
      },
      fitmentType: {
        type: Type.STRING,
        description: "Optional fitment type filter ('OEM' or 'Aftermarket').",
      },
      inStockOnly: {
        type: Type.BOOLEAN,
        description: "When true, returns only linked products currently in stock (stock > 0).",
      },
      limit: {
        type: Type.INTEGER,
        description: "Maximum fitment rows to return (default 15, hard cap 20).",
      },
    },
  },
};

const lookupStockAdjustmentLogsDeclaration: FunctionDeclaration = {
  name: "lookup_stock_adjustment_logs",
  description:
    "Admin-only read-only lookup of stock_adjustment_logs showing who adjusted stock, quantity delta, previous/new stock, reason, and timestamp.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      sku: {
        type: Type.STRING,
        description: "Filter stock adjustment logs by exact or partial SKU.",
      },
      adjustmentType: {
        type: Type.STRING,
        description: "Optional adjustment type filter (e.g. 'restock', 'deduct', 'audit').",
      },
      limit: {
        type: Type.INTEGER,
        description: "Maximum audit log rows to return (default 15, hard cap 20).",
      },
    },
  },
};

export const searchInventoryProductsTool: ReadOnlyAiTool<
  SearchInventoryProductsArgs,
  SearchInventoryProductsResult
> = {
  name: "search_inventory_products",
  description:
    "Read-only lookup of SWIFT products by SKU, name, brand, category, bin location, low-stock, or out-of-stock filters.",
  accessMode: "read-only",
  allowedRoles: ["admin", "cashier"],
  declaration: searchInventoryProductsDeclaration,
  execute: executeSearchInventoryProducts,
};

export const lookupMotomatcherFitmentsTool: ReadOnlyAiTool<
  LookupMotomatcherFitmentsArgs,
  LookupMotomatcherFitmentsResult
> = {
  name: "lookup_motomatcher_fitments",
  description:
    "Read-only MotoMatcher lookup of motorcycle models and their linked compatible products.",
  accessMode: "read-only",
  allowedRoles: ["admin", "cashier"],
  declaration: lookupMotomatcherFitmentsDeclaration,
  execute: executeLookupMotomatcherFitments,
};

export const lookupStockAdjustmentLogsTool: ReadOnlyAiTool<
  LookupStockAdjustmentLogsArgs,
  LookupStockAdjustmentLogsResult
> = {
  name: "lookup_stock_adjustment_logs",
  description:
    "Admin-only read-only lookup of inventory stock adjustment audit logs.",
  accessMode: "read-only",
  allowedRoles: ["admin"],
  declaration: lookupStockAdjustmentLogsDeclaration,
  execute: executeLookupStockAdjustmentLogs,
};

/**
 * Idempotently registers all SIAA-130 read-only inventory, MotoMatcher,
 * and Admin-only stock adjustment audit tools in the centralized tool registry.
 */
export function registerInventoryReadOnlyTools(): void {
  registerReadOnlyTool(searchInventoryProductsTool);
  registerReadOnlyTool(lookupMotomatcherFitmentsTool);
  registerReadOnlyTool(lookupStockAdjustmentLogsTool);
}
