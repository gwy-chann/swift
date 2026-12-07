import type {
  StockAdjustmentLogEntry,
  StockAuditSummaryMetrics,
  StockAuditFilterOptions,
} from '../types/stock-audit.ts';
import type { StockAdjustmentLog } from '../types/logs.ts';
import { neutralizeCsvFormula } from '../security/csv-sanitizer.ts';

/**
 * Maps a client StockAdjustmentLog (from InventoryStore) to a presentation StockAdjustmentLogEntry.
 */
export function mapStockAdjustmentLogToEntry(
  log: StockAdjustmentLog
): StockAdjustmentLogEntry {
  let quantityDelta = 0;
  const match = /([+-]?\d+)/.exec(log.change || '');
  if (match) {
    quantityDelta = Number.parseInt(match[1], 10) || 0;
  }

  return {
    id: log.id,
    sku: log.sku,
    adjustmentType: log.type,
    quantityDelta,
    previousStock: 0,
    newStock: 0,
    reason: log.reason,
    userName: log.user,
    createdAt: log.timestamp || new Date().toISOString(),
  };
}

/**
 * Calculates aggregated inventory metrics across stock adjustment log entries.
 * Shrinkage represents inventory reduction (negative deltas), while intake represents positive deltas.
 */
export function calculateSummaryMetrics(
  logs: StockAdjustmentLogEntry[]
): StockAuditSummaryMetrics {
  let netDelta = 0;
  let totalShrinkage = 0;
  let totalIntake = 0;

  for (const log of logs) {
    netDelta += log.quantityDelta;
    if (log.quantityDelta < 0) {
      totalShrinkage += Math.abs(log.quantityDelta);
    } else {
      totalIntake += log.quantityDelta;
    }
  }

  return {
    totalCount: logs.length,
    netDelta,
    totalShrinkage,
    totalIntake,
  };
}

/**
 * Formats an ISO datetime string into local or readable standard audit format (YYYY-MM-DD HH:mm).
 */
export function formatAuditTimestamp(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    const pad = (n: number) => String(n).padStart(2, '0');
    const year = d.getUTCFullYear();
    const month = pad(d.getUTCMonth() + 1);
    const day = pad(d.getUTCDate());
    const hours = pad(d.getUTCHours());
    const minutes = pad(d.getUTCMinutes());
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  } catch {
    return isoDate;
  }
}

/**
 * Helper to escape CSV field values according to RFC 4180 standards,
 * with OWASP CSV formula-injection neutralization for text fields (SIAA-144).
 */
function escapeCsvField(
  value: string | number | null | undefined,
  neutralizeFormula = true
): string {
  if (value === null || value === undefined) {
    return '""';
  }
  const raw = String(value);
  const str = neutralizeFormula ? neutralizeCsvFormula(raw) : raw;
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

/**
 * Generates an RFC 4180-compliant CSV string from stock adjustment log entries.
 */
export function generateAuditCsv(logs: StockAdjustmentLogEntry[]): string {
  const headers = [
    'Timestamp (UTC)',
    'SKU',
    'Adjustment Type',
    'Quantity Delta',
    'Previous Stock',
    'New Stock',
    'Reason / Reference',
    'Authorized User',
  ];

  const rows = logs.map((log) => [
    escapeCsvField(formatAuditTimestamp(log.createdAt), false),
    escapeCsvField(log.sku, true),
    escapeCsvField(log.adjustmentType, true),
    escapeCsvField(log.quantityDelta > 0 ? `+${log.quantityDelta}` : `${log.quantityDelta}`, false),
    escapeCsvField(log.previousStock, false),
    escapeCsvField(log.newStock, false),
    escapeCsvField(log.reason, true),
    escapeCsvField(log.userName, true),
  ]);

  const csvLines = [
    headers.map((h) => `"${h}"`).join(','),
    ...rows.map((row) => row.join(',')),
  ];

  return csvLines.join('\r\n');
}

/**
 * Filters and deterministically sorts an array of stock adjustment log entries.
 */
export function filterStockAdjustmentLogs(
  logs: StockAdjustmentLogEntry[],
  filters: StockAuditFilterOptions
): StockAdjustmentLogEntry[] {
  let result = [...logs];

  if (filters.sku && filters.sku.trim().length > 0) {
    const targetSku = filters.sku.trim().toLowerCase();
    result = result.filter((item) =>
      item.sku.toLowerCase().includes(targetSku)
    );
  }

  if (
    filters.adjustmentType &&
    filters.adjustmentType.trim().length > 0 &&
    filters.adjustmentType !== 'All'
  ) {
    const targetType = filters.adjustmentType.trim().toLowerCase();
    result = result.filter(
      (item) => item.adjustmentType.toLowerCase() === targetType
    );
  }

  if (filters.search && filters.search.trim().length > 0) {
    const query = filters.search.trim().toLowerCase();
    result = result.filter(
      (item) =>
        item.sku.toLowerCase().includes(query) ||
        item.reason.toLowerCase().includes(query) ||
        item.userName.toLowerCase().includes(query) ||
        item.adjustmentType.toLowerCase().includes(query)
    );
  }

  if (filters.startDate) {
    const startMs = new Date(filters.startDate).getTime();
    result = result.filter(
      (item) => new Date(item.createdAt).getTime() >= startMs
    );
  }

  if (filters.endDate) {
    const endMs = new Date(filters.endDate).getTime();
    result = result.filter(
      (item) => new Date(item.createdAt).getTime() <= endMs
    );
  }

  // Deterministic ordering: created_at DESC, then id DESC
  result.sort((a, b) => {
    const diff =
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (diff !== 0) return diff;
    return b.id.localeCompare(a.id);
  });

  return result;
}
