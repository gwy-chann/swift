import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ExecutiveKpiData,
  WeeklyRevenueData,
  CategoryPnlData,
  RevenueTrendDay,
} from '../types/analytics.ts';
import {
  validateExecutiveKpis,
  validateCategoryPnl,
} from './contracts.ts';
import {
  normalizeWeeklyRevenue,
  getEmptyExecutiveKpis,
  getEmptyWeeklyRevenue,
  getEmptyCategoryPnl,
} from './mapper.ts';

function formatObjectError(error: object): string {
  const err = error as { message?: unknown; details?: unknown; code?: unknown };
  const parts: string[] = [];

  const msg = typeof err.message === 'string' ? err.message.trim() : '';
  if (msg) parts.push(msg);

  const code = typeof err.code === 'string' || typeof err.code === 'number' ? String(err.code) : '';
  if (code) parts.push(`(${code})`);

  const details = typeof err.details === 'string' ? err.details.trim() : '';
  if (details) parts.push(`- ${details}`);

  if (parts.length > 0) {
    return parts.join(' ');
  }

  try {
    return JSON.stringify(error);
  } catch {
    return '[Unserializable Error]';
  }
}

function formatRpcError(error: unknown): string {
  if (!error) {
    return 'No data returned';
  }
  if (typeof error === 'object') {
    return formatObjectError(error);
  }
  return typeof error === 'string' ? error : String(error);
}

/**
 * Fetches executive operational KPIs via Supabase stored procedure `get_executive_kpis`.
 * @param client Supabase client instance (browser or server)
 * @param date Optional ISO date string 'YYYY-MM-DD' (defaults to current date)
 */
export async function fetchExecutiveKpis(
  client: SupabaseClient,
  date?: string
): Promise<ExecutiveKpiData> {
  try {
    const params = date ? { p_date: date } : {};
    const { data, error } = await client.rpc('get_executive_kpis', params);

    if (error || !data) {
      console.warn('[Analytics RPC] Error calling get_executive_kpis:', formatRpcError(error));
      return getEmptyExecutiveKpis();
    }

    const validation = validateExecutiveKpis(data);
    if (!validation.success || !validation.data) {
      console.warn('[Analytics RPC] Validation warning for get_executive_kpis:', validation.error);
      return getEmptyExecutiveKpis();
    }

    return validation.data;
  } catch (err) {
    console.warn('[Analytics RPC] Unexpected exception in fetchExecutiveKpis:', err);
    return getEmptyExecutiveKpis();
  }
}

/**
 * Fetches rolling 7-day revenue comparison via Supabase stored procedure `get_revenue_trend_7d`.
 * @param client Supabase client instance (browser or server)
 * @param endDate Optional ISO date string 'YYYY-MM-DD' (defaults to current date)
 */
export async function fetchRevenueTrend7d(
  client: SupabaseClient,
  endDate?: string
): Promise<WeeklyRevenueData> {
  try {
    const params = endDate ? { p_end_date: endDate } : {};
    const { data, error } = await client.rpc('get_revenue_trend_7d', params);

    if (error || !data || !Array.isArray(data)) {
      console.warn('[Analytics RPC] Error calling get_revenue_trend_7d:', formatRpcError(error));
      return getEmptyWeeklyRevenue();
    }

    return normalizeWeeklyRevenue(data as Partial<RevenueTrendDay>[]);
  } catch (err) {
    console.warn('[Analytics RPC] Unexpected exception in fetchRevenueTrend7d:', err);
    return getEmptyWeeklyRevenue();
  }
}

/**
 * Fetches categorized P&L and COGS breakdown via Supabase stored procedure `get_category_pnl`.
 * @param client Supabase client instance (browser or server)
 * @param startDate Start timestamp or Date instance
 * @param endDate End timestamp or Date instance
 */
export async function fetchCategoryPnl(
  client: SupabaseClient,
  startDate: Date | string,
  endDate: Date | string
): Promise<CategoryPnlData> {
  try {
    const p_start_date =
      startDate instanceof Date ? startDate.toISOString() : new Date(startDate).toISOString();
    const p_end_date =
      endDate instanceof Date ? endDate.toISOString() : new Date(endDate).toISOString();

    const { data, error } = await client.rpc('get_category_pnl', {
      p_start_date,
      p_end_date,
    });

    if (error || !data) {
      console.warn('[Analytics RPC] Error calling get_category_pnl:', formatRpcError(error));
      return getEmptyCategoryPnl();
    }

    const validation = validateCategoryPnl(data);
    if (!validation.success || !validation.data) {
      console.warn('[Analytics RPC] Validation warning for get_category_pnl:', validation.error);
      return getEmptyCategoryPnl();
    }

    const pnlResult = validation.data;
    if (pnlResult.categories && pnlResult.categories.length > 0) {
      for (const c of pnlResult.categories) {
        if (c.vatable_sales === undefined || c.vat_amount === undefined) {
          c.vatable_sales = Math.round(((c.gross_revenue / 1.12) + Number.EPSILON) * 100) / 100;
          c.vat_amount = Math.round(((c.gross_revenue - c.vatable_sales) + Number.EPSILON) * 100) / 100;
          c.tax_exempt_sales = 0;
        }
      }
      if (pnlResult.summary && (!pnlResult.summary.total_vat_collected || pnlResult.summary.total_vat_collected === 0)) {
        pnlResult.summary.total_vatable_sales = Math.round(
          (pnlResult.categories.reduce((s, c) => s + (c.vatable_sales || 0), 0) + Number.EPSILON) * 100
        ) / 100;
        pnlResult.summary.total_vat_collected = Math.round(
          (pnlResult.categories.reduce((s, c) => s + (c.vat_amount || 0), 0) + Number.EPSILON) * 100
        ) / 100;
        pnlResult.summary.total_net_revenue = pnlResult.summary.total_vatable_sales;
        pnlResult.summary.total_tax_exempt_sales = 0;
      }
    }

    return pnlResult;
  } catch (err) {
    console.warn('[Analytics RPC] Unexpected exception in fetchCategoryPnl:', err);
    return getEmptyCategoryPnl();
  }
}
