'use client';

import React, { useState, useEffect, useTransition } from 'react';
import {
  Download,
  Search,
  X,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import type {
  StockAdjustmentLogEntry,
  StockAuditSummaryMetrics,
} from '@/lib/types/stock-audit';
import {
  getStockAdjustmentLogsAction,
  exportStockAdjustmentLogsAction,
} from '@/lib/admin/stock-audit-actions';
import {
  mapStockAdjustmentLogToEntry,
  calculateSummaryMetrics,
} from '@/lib/admin/stock-audit-utils';
import { inventoryStore } from '@/lib/store/inventory-store';
import { StockAuditSummaryKpis } from './stock-audit-summary-kpis';
import { StockAuditTable } from './stock-audit-table';

interface StockAuditPanelProps {
  initialLogs: StockAdjustmentLogEntry[];
  initialMetrics: StockAuditSummaryMetrics;
  initialTotal: number;
  tabSwitcher?: React.ReactNode;
}

export function StockAuditPanel({
  initialLogs,
  initialMetrics,
  tabSwitcher
}: StockAuditPanelProps) {
  const [logs, setLogs] = useState<StockAdjustmentLogEntry[]>(initialLogs);
  const [metrics, setMetrics] =
    useState<StockAuditSummaryMetrics>(initialMetrics);
  const [selectedType, setSelectedType] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isPending, startTransition] = useTransition();
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Scenario 2: Real-time Append on Stock Adjustment Execution
  useEffect(() => {
    let lastSeenCount = inventoryStore.getState().adjustmentLogs.length;

    const unsubscribe = inventoryStore.subscribe(() => {
      const currentLogs = inventoryStore.getState().adjustmentLogs;
      if (currentLogs.length > lastSeenCount) {
        const newlyAdded = currentLogs.slice(0, currentLogs.length - lastSeenCount);
        lastSeenCount = currentLogs.length;

        const mappedEntries: StockAdjustmentLogEntry[] = newlyAdded.map(
          mapStockAdjustmentLogToEntry
        );

        setLogs((prevLogs) => {
          const existingIds = new Set(prevLogs.map((l) => l.id));
          const uniqueNew = mappedEntries.filter((e) => !existingIds.has(e.id));
          if (uniqueNew.length === 0) return prevLogs;

          const updated = [...uniqueNew, ...prevLogs];
          const updatedMetrics = calculateSummaryMetrics(updated);
          setMetrics(updatedMetrics);
          return updated;
        });
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const fetchFilteredLogs = (type: string, search: string) => {
    startTransition(async () => {
      const res = await getStockAdjustmentLogsAction({
        adjustmentType: type,
        search,
      });

      if (res.success) {
        setLogs(res.logs);
        setMetrics(res.metrics);
      }
    });
  };

  const handleRefresh = () => {
    fetchFilteredLogs(selectedType, searchQuery);
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const res = await exportStockAdjustmentLogsAction({
        adjustmentType: selectedType,
        search: searchQuery,
      });

      if (res.success && res.csvContent) {
        const blob = new Blob([res.csvContent], {
          type: 'text/csv;charset=utf-8;',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute(
          'download',
          res.filename || `stock-adjustment-audit-${new Date().toISOString().slice(0, 10)}.csv`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch {
      // Graceful error suppression on export failure
    } finally {
      setIsExporting(false);
    }
  };

  const isFiltered = searchQuery.trim().length > 0 || selectedType !== 'All';

  const handleResetFilters = () => {
    setSelectedType('All');
    setSearchQuery('');
    fetchFilteredLogs('All', '');
  };

  return (
    <div className="space-y-6">
      {/* 1. Action Toolbar (Search, Filter, Export with Tabs) */}
      <div className="p-4 rounded-lg bg-bg-card border border-border flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-xs">
        {/* Search Input Box (Left Side) */}
        <div className="relative flex-1 min-w-[200px]">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-muted">
            <Search className="w-4 h-4" />
          </div>
          <input
            id="stockAuditFilterSku"
            type="text"
            placeholder="Search SKU, reason, user..."
            aria-label="Search stock adjustments"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              fetchFilteredLogs(selectedType, e.target.value);
            }}
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-bg-input text-text-primary rounded-md border border-border focus:outline-hidden focus:border-border-focus focus:ring-1 focus:ring-border-focus placeholder:text-text-muted transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                fetchFilteredLogs(selectedType, '');
              }}
              aria-label="Clear search query"
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Tab Switcher & Filter Selectors Row (Right Side) */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tabSwitcher && <div className="shrink-0">{tabSwitcher}</div>}

          {/* Adjustment Type Dropdown */}
          <div className="relative flex-1 sm:flex-initial">
            <select
              id="stockAuditFilterType"
              value={selectedType}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedType(val);
                fetchFilteredLogs(val, searchQuery);
              }}
              aria-label="Filter by category"
              className="w-full sm:w-auto px-3 py-2 text-xs sm:text-sm bg-bg-input text-text-primary rounded-md border border-border focus:outline-hidden focus:border-border-focus focus:ring-1 focus:ring-border-focus cursor-pointer transition-colors"
            >
              <option value="All">All Categories</option>
              <option value="Physical Count">Physical Count</option>
              <option value="Damaged Goods">Damaged Goods</option>
              <option value="Supplier Return">Supplier Return</option>
              <option value="Internal Use">Internal Use</option>
              <option value="Restock Inbound">Restock Inbound</option>
              <option value="POS Sale">POS Sale</option>
            </select>
          </div>

          {/* Reset Filter Button */}
          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              aria-label="Reset all filters"
              className="flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-md bg-bg-muted hover:bg-bg-hover text-text-secondary hover:text-text-primary border border-border-subtle transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Aggregated Shrinkage & Inventory KPIs */}
      <StockAuditSummaryKpis metrics={metrics} isLoading={isPending} />

      {/* 3. Ledger Panel Container */}
      <div className="rounded-xl bg-bg-card border border-border shadow-xs overflow-hidden">
        {/* Table Action Header */}
        <div className="p-4 border-b border-border bg-bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Stock Adjustment Ledger</h3>
            <p className="text-xs text-text-secondary">Immutable historical record of all inventory reconciliations</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isPending}
              title="Refresh stock audit trail"
              aria-label="Refresh stock audit trail"
              className="flex items-center justify-center p-2 rounded-md bg-bg-muted hover:bg-bg-hover text-text-secondary hover:text-text-primary border border-border-subtle transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isPending ? 'animate-spin' : ''}`}
              />
            </button>

            {/* CSV Export Button */}
            <button
              id="exportStockAuditBtn"
              type="button"
              onClick={handleExportCsv}
              disabled={isExporting}
              aria-label="Export stock audit trail"
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-md bg-primary hover:bg-primary-hover text-text-light shadow-xs transition-all cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Exporting...' : 'Export Stock Audit'}</span>
            </button>
          </div>
        </div>

        {/* Table of Records */}
        <StockAuditTable logs={logs} isLoading={isPending} />
      </div>
    </div>
  );
}
