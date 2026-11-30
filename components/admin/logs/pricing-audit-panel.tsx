'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  X,
  RotateCcw,
  Tag,
  Clock,
  Wrench,
  TrendingUp,
  RefreshCw,
  Layers,
  ArrowRight
} from 'lucide-react';
import type { PricingRulesAuditLog } from '@/lib/types/pricing';
import type { ServiceRateAuditLog } from '@/lib/types/service';
import { TablePagination, usePagination } from '@/components/common/table-pagination';

export interface UnifiedRateAuditEntry {
  id: string;
  timestamp: string;
  user: string;
  category: 'MARKUP_RULES' | 'HOURLY_BENCHMARK' | 'SERVICE_FLAT_RATE';
  categoryLabel: string;
  summary: string;
  oldValue: string;
  newValue: string;
  reason: string;
}

interface PricingAuditPanelProps {
  pricingLogs: PricingRulesAuditLog[];
  serviceRateLogs: ServiceRateAuditLog[];
  tabSwitcher?: React.ReactNode;
}

function formatAuditTimestamp(isoString?: string): string {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString.replace('T', ' ').substring(0, 19);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  } catch {
    return isoString.replace('T', ' ').substring(0, 19);
  }
}

export function PricingAuditPanel({
  pricingLogs,
  serviceRateLogs,
  tabSwitcher
}: PricingAuditPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'MARKUP_RULES' | 'HOURLY_BENCHMARK' | 'SERVICE_FLAT_RATE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Unify and normalize all audit logs into chronological entries
  const allEntries: UnifiedRateAuditEntry[] = useMemo(() => {
    const list: UnifiedRateAuditEntry[] = [];

    // Map pricing rules audit logs
    pricingLogs.forEach((log) => {
      const isLaborChanged = log.oldHourlyLaborRate !== log.newHourlyLaborRate;
      const isMarkupChanged =
        log.oldRetailMarkup !== log.newRetailMarkup ||
        log.oldWholesaleMarkup !== log.newWholesaleMarkup ||
        log.oldAftermarketMarkup !== log.newAftermarketMarkup;

      if (isMarkupChanged || (!isLaborChanged && !isMarkupChanged)) {
        const changes: string[] = [];
        if (log.oldRetailMarkup !== log.newRetailMarkup) {
          changes.push(`Retail: ${log.oldRetailMarkup}% → ${log.newRetailMarkup}%`);
        }
        if (log.oldWholesaleMarkup !== log.newWholesaleMarkup) {
          changes.push(`Wholesale: ${log.oldWholesaleMarkup}% → ${log.newWholesaleMarkup}%`);
        }
        if (log.oldAftermarketMarkup !== log.newAftermarketMarkup) {
          changes.push(`Aftermarket: ${log.oldAftermarketMarkup}% → ${log.newAftermarketMarkup}%`);
        }

        list.push({
          id: `markup-${log.id}`,
          timestamp: log.createdAt,
          user: 'Carlos Rodriguez (Admin)',
          category: 'MARKUP_RULES',
          categoryLabel: 'Global Markup Rules',
          summary: changes.length > 0 ? changes.join(', ') : 'Global parts markup baseline verified',
          oldValue: `R:${log.oldRetailMarkup}% W:${log.oldWholesaleMarkup}% A:${log.oldAftermarketMarkup}%`,
          newValue: `R:${log.newRetailMarkup}% W:${log.newWholesaleMarkup}% A:${log.newAftermarketMarkup}%`,
          reason: log.reason || 'Admin global markup update'
        });
      }

      if (isLaborChanged) {
        list.push({
          id: `labor-${log.id}`,
          timestamp: log.createdAt,
          user: 'Carlos Rodriguez (Admin)',
          category: 'HOURLY_BENCHMARK',
          categoryLabel: 'Hourly Labor Benchmark',
          summary: `Shop base rate adjusted from ₱${log.oldHourlyLaborRate.toFixed(2)} to ₱${log.newHourlyLaborRate.toFixed(2)}/hr`,
          oldValue: `₱${log.oldHourlyLaborRate.toFixed(2)}/hr`,
          newValue: `₱${log.newHourlyLaborRate.toFixed(2)}/hr`,
          reason: log.reason || 'Shop labor rate benchmark update'
        });
      }
    });

    // Map individual labor services rate changes
    serviceRateLogs.forEach((log) => {
      list.push({
        id: `srv-${log.id}`,
        timestamp: typeof log.createdAt === 'string' ? log.createdAt : new Date(log.createdAt).toISOString(),
        user: 'Carlos Rodriguez (Admin)',
        category: 'SERVICE_FLAT_RATE',
        categoryLabel: 'Workshop Service Flat Rate',
        summary: `Flat rate for service [${log.serviceCode}] adjusted`,
        oldValue: `₱${log.oldRate.toFixed(2)}`,
        newValue: `₱${log.newRate.toFixed(2)}`,
        reason: log.reason || 'Admin flat rate adjustment'
      });
    });

    // Sort descending by timestamp
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [pricingLogs, serviceRateLogs]);

  // Filtered list
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEntries.filter((entry) => {
      const matchesCategory = categoryFilter === 'ALL' || entry.category === categoryFilter;
      const matchesSearch =
        !q ||
        entry.user.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q) ||
        entry.categoryLabel.toLowerCase().includes(q);

      return matchesCategory && matchesSearch;
    });
  }, [allEntries, categoryFilter, searchQuery]);

  const pagination = usePagination(filteredEntries, 10);

  const isFiltered = searchQuery.trim().length > 0 || categoryFilter !== 'ALL';

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    pagination.resetPage();
  };

  return (
    <div className="space-y-6">
      {/* 1. Filter & Search Action Toolbar (Reference Card Style with Tabs) */}
      <div className="p-4 rounded-lg bg-bg-card border border-border flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-xs">
        {/* Search Input Box (Left Side) */}
        <div className="relative flex-1 min-w-[200px]">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-muted">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              pagination.resetPage();
            }}
            placeholder="Search by actor, reason, or service..."
            aria-label="Search audit trail"
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-bg-input text-text-primary rounded-md border border-border focus:outline-hidden focus:border-border-focus focus:ring-1 focus:ring-border-focus placeholder:text-text-muted transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                pagination.resetPage();
              }}
              aria-label="Clear search query"
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Tab Switcher & Filter Controls (Right Side) */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tabSwitcher && <div className="shrink-0">{tabSwitcher}</div>}

          {/* Category Filter Dropdown */}
          <div className="relative flex-1 sm:flex-initial">
            <select
              id="pricingAuditCategoryFilter"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as any);
                pagination.resetPage();
              }}
              aria-label="Filter by audit category"
              className="w-full sm:w-auto px-3 py-2 text-xs sm:text-sm bg-bg-input text-text-primary rounded-md border border-border focus:outline-hidden focus:border-border-focus focus:ring-1 focus:ring-border-focus cursor-pointer transition-colors"
            >
              <option value="ALL">All Categories</option>
              <option value="MARKUP_RULES">Markup Rules</option>
              <option value="HOURLY_BENCHMARK">Hourly Benchmark</option>
              <option value="SERVICE_FLAT_RATE">Service Rates</option>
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

      {/* 2. KPI Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Total Pricing Audits</span>
            <Layers className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-black font-mono text-text-primary">
            {allEntries.length}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Immutable pricing audit entries recorded
          </p>
        </div>

        <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Global Markup Logs</span>
            <Tag className="w-4 h-4 text-secondary" />
          </div>
          <div className="text-2xl font-black font-mono text-text-primary">
            {allEntries.filter((e) => e.category === 'MARKUP_RULES').length}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Retail, Wholesale & Aftermarket changes
          </p>
        </div>

        <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Labor Benchmark Logs</span>
            <Clock className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl font-black font-mono text-text-primary">
            {allEntries.filter((e) => e.category === 'HOURLY_BENCHMARK').length}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Hourly shop baseline rate revisions
          </p>
        </div>

        <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Service Rate Logs</span>
            <Wrench className="w-4 h-4 text-success" />
          </div>
          <div className="text-2xl font-black font-mono text-success">
            {allEntries.filter((e) => e.category === 'SERVICE_FLAT_RATE').length}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Workshop flat-rate service schedule adjustments
          </p>
        </div>
      </div>

      {/* 3. Main Audit Table Card */}
      <div className="bg-bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-bg-base/75 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Changed By</th>
                <th className="py-3 px-4">Audit Category</th>
                <th className="py-3 px-4">Change Summary</th>
                <th className="py-3 px-4">Previous Value</th>
                <th className="py-3 px-4">New Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-text-muted text-xs">
                    No pricing audit log records found matching the active filter.
                  </td>
                </tr>
              ) : (
                pagination.paginatedItems.map((entry) => (
                  <tr key={entry.id} className="hover:bg-bg-hover/50 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-text-secondary text-[11px]">
                      {formatAuditTimestamp(entry.timestamp)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-text-primary whitespace-nowrap">
                      {entry.user}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          entry.category === 'MARKUP_RULES'
                            ? 'bg-secondary-light text-secondary border border-secondary/20'
                            : entry.category === 'HOURLY_BENCHMARK'
                            ? 'bg-accent-light text-accent border border-accent/20'
                            : 'bg-primary-light text-primary border border-primary/20'
                        }`}
                      >
                        {entry.categoryLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-text-primary font-medium max-w-xs truncate">
                      {entry.summary}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-text-muted whitespace-nowrap">
                      {entry.oldValue}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-success whitespace-nowrap flex items-center gap-1">
                      <ArrowRight className="w-3 h-3 text-text-muted" />
                      <span>{entry.newValue}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.onPageChange}
          onPageSizeChange={pagination.onPageSizeChange}
          itemName="audit entries"
        />
      </div>
    </div>
  );
}
