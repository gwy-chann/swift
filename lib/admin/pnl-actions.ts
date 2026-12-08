'use server';

import { z } from 'zod';
import type { CategoryPnlData } from '../types/analytics.ts';
import {
  getPeriodTimestampRange,
  type AnalyticsPeriod,
} from './pnl-cogs-utils.ts';
import { getEmptyCategoryPnl } from '../analytics/mapper.ts';
import {
  requireActionSession,
  sanitizeActionError,
} from '../security/api-guard.ts';

export type { AnalyticsPeriod };

const analyticsPeriodSchema = z.enum(['daily', 'weekly', 'monthly']);

export interface CategoryPnlActionResult {
  success: boolean;
  data: CategoryPnlData;
  source: 'database' | 'fallback_mock';
  period: AnalyticsPeriod;
  invoiceCount?: number;
  error?: string;
}

/**
 * Server action to fetch Categorized P&L Breakdown & COGS data.
 * Invokes PostgreSQL RPC get_category_pnl(p_start_date, p_end_date) and calculates exact real invoice count.
 */
export async function getCategoryPnlBreakdownAction(
  period: AnalyticsPeriod = 'daily'
): Promise<CategoryPnlActionResult> {
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return {
      success: false,
      data: getEmptyCategoryPnl(),
      source: 'database',
      period,
      invoiceCount: 0,
      error: auth.error,
    };
  }

  const parsedPeriod = analyticsPeriodSchema.safeParse(period);
  const safePeriod: AnalyticsPeriod = parsedPeriod.success ? parsedPeriod.data : 'daily';
  const { startDate, endDate } = getPeriodTimestampRange(safePeriod);

  try {
    const { createClient, createAdminClient } = await import('../supabase/server.ts');
    const supabase = await createClient();

    // Query actual invoice count from transactions table for this date range
    let { count: actualInvoiceCount, error: countError } = await supabase
      .from('transactions')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', startDate)
      .lte('created_at', endDate);

    if (countError) {
      const adminCountRes = await createAdminClient()
        .from('transactions')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', startDate)
        .lte('created_at', endDate);
      if (!adminCountRes.error) {
        actualInvoiceCount = adminCountRes.count;
        countError = null;
      }
    }

    const invoiceCount = countError ? 0 : (actualInvoiceCount ?? 0);

    let { data, error } = await supabase.rpc('get_category_pnl', {
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (error || !data || !Array.isArray(data.categories) || data.categories.length === 0) {
      const adminRpcRes = await createAdminClient().rpc('get_category_pnl', {
        p_start_date: startDate,
        p_end_date: endDate,
      });
      if (!adminRpcRes.error && adminRpcRes.data) {
        data = adminRpcRes.data;
        error = null;
      }
    }

    if (error || !data || !Array.isArray(data.categories) || data.categories.length === 0) {
      const sanitized = error
        ? sanitizeActionError(error, {
            action: 'getCategoryPnlBreakdownAction',
            code: 'PNL_FETCH_FAILED',
            userMessage: 'Unable to load category P&L breakdown.',
          })
        : undefined;
      return {
        success: true,
        data: getEmptyCategoryPnl(),
        source: 'database',
        period: safePeriod,
        invoiceCount,
        error: sanitized?.error,
      };
    }

    return {
      success: true,
      data: {
        categories: data.categories,
        summary: data.summary,
      },
      source: 'database',
      period: safePeriod,
      invoiceCount,
    };
  } catch (err: unknown) {
    const sanitized = sanitizeActionError(err, {
      action: 'getCategoryPnlBreakdownAction',
      code: 'PNL_FETCH_FAILED',
      userMessage: 'Unable to load category P&L breakdown.',
    });
    return {
      success: true,
      data: getEmptyCategoryPnl(),
      source: 'database',
      period: safePeriod,
      invoiceCount: 0,
      error: sanitized.error,
    };
  }
}
