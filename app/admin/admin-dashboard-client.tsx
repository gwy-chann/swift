'use client';

import React, { useState } from 'react';
import { AdminKpiGrid } from '@/components/admin/admin-kpi-grid';
import { RevenueComparisonChart } from '@/components/admin/revenue-comparison-chart';
import { useExecutiveRealtime } from '@/lib/analytics/use-executive-realtime';
import type { ExecutiveKpiData, WeeklyRevenueData } from '@/lib/types/analytics';

export interface AdminDashboardClientProps {
  initialKpis?: ExecutiveKpiData;
  initialRevenueTrend?: WeeklyRevenueData;
}

export function AdminDashboardClient({
  initialKpis,
  initialRevenueTrend,
}: AdminDashboardClientProps = {}) {
  const [grossRevenue, setGrossRevenue] = useState(
    initialKpis?.gross_revenue_today ?? 45230.0
  );
  const [livePulse, setLivePulse] = useState(false);
  const [salesIncrement, setSalesIncrement] = useState<number | null>(null);
  const [todayPartsIncrement, setTodayPartsIncrement] = useState(0);

  const [activeWorkOrders, setActiveWorkOrders] = useState(
    initialKpis?.active_work_orders_count ?? 8
  );
  const [pendingPartsWorkOrders, setPendingPartsWorkOrders] = useState(
    initialKpis?.pending_parts_count ?? 3
  );

  const [lowStockCount, setLowStockCount] = useState(
    initialKpis?.critical_low_stock_count ?? 3
  );
  const [isLowStockDanger, setIsLowStockDanger] = useState(
    (initialKpis?.critical_low_stock_count ?? 3) > 0
  );

  // Unified executive realtime subscription to operational-intelligence
  useExecutiveRealtime({
    channelName: 'operational-intelligence',
    onTransaction: (tx) => {
      const amount = tx.total_due || 0;
      setGrossRevenue((prev) => prev + amount);
      setSalesIncrement(amount);
      setTodayPartsIncrement((prev) => prev + amount);
      setLivePulse(true);
      setTimeout(() => setLivePulse(false), 4000);
    },
    onWorkOrderChange: (wo) => {
      if (wo.status === 'PENDING_PARTS') {
        setPendingPartsWorkOrders((prev) => prev + 1);
      } else if (wo.status === 'COMPLETED') {
        setActiveWorkOrders((prev) => Math.max(0, prev - 1));
      }
    },
    onStockAlert: () => {
      setLowStockCount((prev) => prev + 1);
      setIsLowStockDanger(true);
    },
  });

  return (
    <div id="view-dashboard" className="space-y-6 sm:space-y-8 animate-fadeIn">
      {/* 4 KPI Stat Cards Grid with Realtime POS Sales Subscription */}
      <AdminKpiGrid
        grossRevenue={grossRevenue}
        grossRevenueYesterday={39605.95}
        revenueGrowthPct={initialKpis?.revenue_growth_pct ?? 14.2}
        livePulse={livePulse}
        salesIncrement={salesIncrement}
        activeWorkOrders={activeWorkOrders}
        pendingPartsWorkOrders={pendingPartsWorkOrders}
        netProfitMarginPct={initialKpis?.net_profit_margin_pct ?? 34.8}
        grossProfitAmount={initialKpis?.gross_profit_amount ?? 182400.0}
        lowStockCount={lowStockCount}
        isLowStockDanger={isLowStockDanger}
        lowStockHref="/admin/inventory?status=low_stock"
      />

      {/* Dashboard Revenue Analytics */}
      <div className="w-full">
        <RevenueComparisonChart
          todayPartsIncrement={todayPartsIncrement}
          initialWeeklyData={initialRevenueTrend}
        />
      </div>
    </div>
  );
}
