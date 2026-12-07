import type { CategoryPnlData } from '../types/analytics.ts';
import type { AnalyticsPeriod } from '../admin/pnl-cogs-utils.ts';
import { neutralizeCsvFormula } from '../security/csv-sanitizer.ts';

/**
 * Sanitizes a string or number for CSV inclusion according to RFC 4180
 * with OWASP CSV formula-injection (DDE) neutralization for string cells (SIAA-144).
 * Wraps fields in double quotes if they contain commas, double quotes, or newlines.
 * Escapes internal double quotes by doubling them ("").
 */
export function sanitizeCsvCell(value: string | number): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value.toFixed(2) : '0.00';
  }
  const str = neutralizeCsvFormula(String(value));
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function computeVatableAndVat(
  gross: number,
  explicitVatable?: number,
  explicitVat?: number
): { vatable: number; vat: number } {
  const vatable =
    explicitVatable !== undefined
      ? explicitVatable
      : Math.round((gross / 1.12 + Number.EPSILON) * 100) / 100;
  const vat =
    explicitVat !== undefined
      ? explicitVat
      : Math.round((gross - vatable + Number.EPSILON) * 100) / 100;
  return { vatable, vat };
}

/**
 * Formats a CategoryPnlData structure into an RFC 4180-compliant CSV string.
 * Structure:
 * Category,Units Sold,Gross Revenue,Vatable Sales,VAT Amount,COGS,Net Profit,Margin %
 * ...category rows...
 * Total,[total_units],[total_gross],[total_vatable],[total_vat],[total_cogs],[total_net],[overall_margin]%
 */
export function generateAccountingCsvString(
  data: CategoryPnlData,
  maxRows?: number
): string {
  const CRLF = '\r\n';
  const headers = [
    'Category',
    'Units Sold',
    'Gross Revenue',
    'Vatable Sales',
    'VAT Amount',
    'COGS',
    'Net Profit',
    'Margin %',
  ];
  const rows: string[] = [headers.join(',')];

  if (Array.isArray(data.categories)) {
    const categoriesToEmit =
      typeof maxRows === 'number' && maxRows >= 0
        ? data.categories.slice(0, maxRows)
        : data.categories;
    for (const item of categoriesToEmit) {
      const marginPct = Number.isFinite(item.margin_pct) ? item.margin_pct.toFixed(1) : '0.0';
      const gross = item.gross_revenue ?? 0;
      const { vatable, vat } = computeVatableAndVat(gross, item.vatable_sales, item.vat_amount);

      const row = [
        sanitizeCsvCell(item.category),
        String(item.units_sold ?? 0),
        sanitizeCsvCell(gross),
        sanitizeCsvCell(vatable),
        sanitizeCsvCell(vat),
        sanitizeCsvCell(item.cogs ?? 0),
        sanitizeCsvCell(item.net_profit ?? 0),
        `${marginPct}%`,
      ];
      rows.push(row.join(','));
    }
  }

  // Summary footer row
  const summary = data.summary || {
    total_units_sold: 0,
    total_gross_revenue: 0,
    total_cogs: 0,
    total_net_profit: 0,
    overall_margin_pct: 0,
  };

  const totalGross = summary.total_gross_revenue ?? 0;
  const { vatable: totalVatable, vat: totalVat } = computeVatableAndVat(
    totalGross,
    summary.total_vatable_sales,
    summary.total_vat_collected
  );

  const overallMargin = Number.isFinite(summary.overall_margin_pct)
    ? summary.overall_margin_pct.toFixed(1)
    : '0.0';

  const footerRow = [
    'Total',
    String(summary.total_units_sold ?? 0),
    sanitizeCsvCell(totalGross),
    sanitizeCsvCell(totalVatable),
    sanitizeCsvCell(totalVat),
    sanitizeCsvCell(summary.total_cogs ?? 0),
    sanitizeCsvCell(summary.total_net_profit ?? 0),
    `${overallMargin}%`,
  ];
  rows.push(footerRow.join(','));

  return rows.join(CRLF) + CRLF;
}

/**
 * Computes date range for a designated financial period.
 */
export function computePeriodDateRange(period: AnalyticsPeriod = 'daily'): { start: Date; end: Date } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (period === 'monthly') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return { start, end };
  }

  if (period === 'weekly') {
    const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
    return { start, end };
  }

  // Default: daily
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return { start, end };
}
