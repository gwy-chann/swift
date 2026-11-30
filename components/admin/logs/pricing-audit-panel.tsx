'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  ShieldCheck,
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
  serviceRateLogs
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
          user: log.userName || 'Admin Manager',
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
          user: log.userName || 'Service Desk Manager',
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
        user: log.userName || 'Service Desk Manager',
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

  return (
    <div className="space-y-6">
      {/* KPI Overview Grid */}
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

      {/* Main Audit Table Card */}
      <div className="bg-bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        {/* Header & Controls */}
        <div className="p-4 sm:p-5 border-b border-border space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                Pricing & Labor Rate Audit Trail
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-success-light text-success border border-success/20">
                  Tamper-Resistant Ledger
                </span>
              </h3>
              <p className="text-xs text-text-secondary">
                Authoritative history of commercial markup rules, hourly rate benchmarks, and workshop catalog charges.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-text-muted">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>RLS Enforced • Immutable</span>
            </div>
          </div>

          {/* Filters & Search Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  categoryFilter === 'ALL'
                    ? 'bg-primary text-text-light shadow-xs'
                    : 'bg-bg-base text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                }`}
              >
                All Audits ({allEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('MARKUP_RULES')}
                className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  categoryFilter === 'MARKUP_RULES'
                    ? 'bg-primary text-text-light shadow-xs'
                    : 'bg-bg-base text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                }`}
              >
                Markup Rules
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('HOURLY_BENCHMARK')}
                className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  categoryFilter === 'HOURLY_BENCHMARK'
                    ? 'bg-primary text-text-light shadow-xs'
                    : 'bg-bg-base text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                }`}
              >
                Hourly Benchmark
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('SERVICE_FLAT_RATE')}
                className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  categoryFilter === 'SERVICE_FLAT_RATE'
                    ? 'bg-primary text-text-light shadow-xs'
                    : 'bg-bg-base text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                }`}
              >
                Service Rates
              </button>
            </div>

            {/* Search Input */}
            <div className="relative min-w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Search by actor, reason, or service..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-bg-input border border-border rounded-lg text-text-primary placeholder:text-text-muted focus:border-primary outline-hidden"
              />
            </div>
          </div>
        </div>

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
                <th className="py-3 px-4">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-text-muted text-xs">
                    No pricing audit log records found matching the active filter.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => (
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
                    <td className="py-3 px-4 text-text-secondary text-[11px] max-w-xs truncate">
                      {entry.reason}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
