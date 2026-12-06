/**
 * Contract definitions for SIAA-130 Read-Only Inventory, MotoMatcher & Stock Audit Tools
 */

export const INVENTORY_TOOL_LIMITS = {
  DEFAULT_LIMIT: 15,
  MAX_LIMIT: 20,
} as const;

export interface SearchInventoryProductsArgs {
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

export interface LookupMotomatcherFitmentsArgs {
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

export interface LookupStockAdjustmentLogsArgs {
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
