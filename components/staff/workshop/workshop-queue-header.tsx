"use client";

import React from "react";
import { Clock, Gauge, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { WorkshopQueueSummary } from "@/lib/types/workshop";

interface WorkshopQueueHeaderProps {
  summary: WorkshopQueueSummary;
  mechanicName?: string;
  isRefreshing?: boolean;
  onRefresh?: () => void;
}

export function WorkshopQueueHeader({
  summary,
}: Readonly<WorkshopQueueHeaderProps>) {
  const bayUtilizationPercent =
    summary.totalBaysCount > 0
      ? Math.min(100, Math.round((summary.activeBaysCount / summary.totalBaysCount) * 100))
      : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
      {/* KPI 1: My Active Jobs */}
      <div className="rounded-xl border border-border-subtle bg-bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
            My Active Jobs
          </span>
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-text-primary tracking-tight">
            {summary.myJobsCount}
          </span>
          <span className="text-xs text-text-muted">jobs assigned</span>
        </div>
        <div className="mt-2 text-[11px] text-text-secondary flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
          <span>Active work orders in progress or waiting</span>
        </div>
      </div>

      {/* KPI 2: Bay Utilization */}
      <div className="rounded-xl border border-border-subtle bg-bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
            Bay Utilization
          </span>
          <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Gauge className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-purple-600 dark:text-purple-400 tracking-tight">
            {summary.activeBaysCount} / {summary.totalBaysCount}
          </span>
          <span className="text-xs text-text-muted">
            bays occupied ({bayUtilizationPercent}%)
          </span>
        </div>
        <div className="mt-2 w-full bg-border-subtle h-1.5 rounded-full overflow-hidden">
          <div
            className="bg-purple-600 h-full rounded-full transition-all duration-500"
            style={{ width: `${bayUtilizationPercent}%` }}
          />
        </div>
      </div>

      {/* KPI 3: Pending Parts */}
      <div className="rounded-xl border border-border-subtle bg-bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
            Pending Parts
          </span>
          <div className="w-8 h-8 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-red-600 dark:text-red-400 tracking-tight">
            {summary.pendingPartsCount}
          </span>
          <span className="text-xs text-text-muted">stalled jobs</span>
        </div>
        <div className="mt-2 text-[11px] text-text-secondary">
          Awaiting runner or inventory replenishment
        </div>
      </div>

      {/* KPI 4: Completed Today */}
      <div className="rounded-xl border border-border-subtle bg-bg-surface p-4 shadow-xs hover:border-primary/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
            Completed Today
          </span>
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
            {summary.completedTodayCount}
          </span>
          <span className="text-xs text-text-muted">done today</span>
        </div>
        <div className="mt-2 text-[11px] text-text-secondary">
          Released and finished repairs
        </div>
      </div>
    </div>
  );
}
