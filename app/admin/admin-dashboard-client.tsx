'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AdminKpiGrid } from '@/components/admin/admin-kpi-grid';
import { RevenueComparisonChart } from '@/components/admin/revenue-comparison-chart';
import { useExecutiveRealtime } from '@/lib/analytics/use-executive-realtime';
import {
  getExecutiveKpisAction,
  getRevenueTrendAction,
} from '@/lib/analytics/actions';
import { getEmptyExecutiveKpis } from '@/lib/analytics/mapper';
import type { ExecutiveKpiData, WeeklyRevenueData } from '@/lib/types/analytics';

export interface AdminDashboardClientProps {
  initialKpis?: ExecutiveKpiData;
  initialRevenueTrend?: WeeklyRevenueData;
}

const LIVE_POLL_INTERVAL_MS = 30_000;

export function AdminDashboardClient({
  initialKpis,
  initialRevenueTrend,
}: AdminDashboardClientProps = {}) {
  const [liveKpis, setLiveKpis] = useState<ExecutiveKpiData | null>(null);
  const [liveRevenueTrend, setLiveRevenueTrend] = useState<WeeklyRevenueData | null>(null);
  const [livePulse, setLivePulse] = useState(false);
  const [salesIncrement, setSalesIncrement] = useState<number | null>(null);
  const [todayPartsIncrement, setTodayPartsIncrement] = useState(0);
  const isRefreshingRef = useRef(false);

  const kpis = liveKpis ?? initialKpis ?? getEmptyExecutiveKpis();
  const revenueTrend = liveRevenueTrend ?? initialRevenueTrend;

  const refreshDashboard = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    try {
      const [freshKpis, freshTrend] = await Promise.all([
        getExecutiveKpisAction(),
        getRevenueTrendAction(),
      ]);
      setLiveKpis(freshKpis);
      setLiveRevenueTrend(freshTrend);
      setTodayPartsIncrement(0);
    } catch {
      // Keep last known good state on transient network failure
    } finally {
      isRefreshingRef.current = false;
    }
  }, []);

  // Re-sync live database metrics on tab focus and periodic background interval
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshDashboard();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshDashboard();
      }
    }, LIVE_POLL_INTERVAL_MS);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [refreshDashboard]);

  // Unified executive realtime subscription to operational-intelligence
  useExecutiveRealtime({
    channelName: 'operational-intelligence',
    onTransaction: (tx) => {
      const amount = tx.total_due || 0;
      setLiveKpis((prev) => {
        const base = prev ?? initialKpis ?? getEmptyExecutiveKpis();
        return {
          ...base,
          gross_revenue_today: base.gross_revenue_today + amount,
        };
      });
      setSalesIncrement(amount);
      setTodayPartsIncrement((prev) => prev + amount);
      setLivePulse(true);
      setTimeout(() => setLivePulse(false), 4000);
      void refreshDashboard();
    },
    onStockAlert: () => {
      void refreshDashboard();
    },
  });

  const isLowStockDanger = kpis.critical_low_stock_count > 0;

  return (
    <div id="view-dashboard" className="space-y-6 sm:space-y-8 animate-fadeIn">
      {/* 3 KPI Stat Cards Grid with Realtime POS Sales Subscription */}
      <AdminKpiGrid
        grossRevenue={kpis.gross_revenue_today}
        grossRevenueYesterday={kpis.gross_revenue_yesterday}
        revenueGrowthPct={kpis.revenue_growth_pct}
        livePulse={livePulse}
        salesIncrement={salesIncrement}
        netProfitMarginPct={kpis.net_profit_margin_pct}
        grossProfitAmount={kpis.gross_profit_amount}
        lowStockCount={kpis.critical_low_stock_count}
        isLowStockDanger={isLowStockDanger}
        lowStockHref="/admin/inventory?status=low_stock"
      />

      {/* Dashboard Revenue Analytics */}
      <div className="w-full">
        <RevenueComparisonChart
          todayPartsIncrement={todayPartsIncrement}
          initialWeeklyData={revenueTrend}
        />
      </div>
    </div>
  );
}
