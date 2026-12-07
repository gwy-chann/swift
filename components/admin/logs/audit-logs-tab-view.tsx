'use client';

import React, { useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { StockAuditPanel } from './stock-audit-panel';
import { PricingAuditPanel } from './pricing-audit-panel';
import { AuditLogsTable } from './audit-logs-table';
import type {
  StockAdjustmentLogEntry,
  StockAuditSummaryMetrics,
} from '@/lib/types/stock-audit';
import type { PricingRulesAuditLog } from '@/lib/types/pricing';
import type { ServiceRateAuditLog } from '@/lib/types/service';
import type { SecurityAuditLog } from '@/lib/types/audit';
import { isHighSeverityAnomalyEvent } from '@/lib/security/audit-taxonomy';

interface AuditLogsTabViewProps {
  stockLogs: StockAdjustmentLogEntry[];
  stockMetrics: StockAuditSummaryMetrics;
  stockTotal: number;
  pricingLogs: PricingRulesAuditLog[];
  serviceRateLogs: ServiceRateAuditLog[];
  securityLogs?: SecurityAuditLog[];
  securityTotal?: number;
}

export function AuditLogsTabView({
  stockLogs,
  stockMetrics,
  stockTotal,
  pricingLogs,
  serviceRateLogs,
  securityLogs = [],
  securityTotal = 0,
}: AuditLogsTabViewProps) {
  const [activeTab, setActiveTab] = useState<'SECURITY' | 'PRICING' | 'STOCK'>('SECURITY');

  const anomalyCount = useMemo(
    () => securityLogs.filter((log) => isHighSeverityAnomalyEvent(log)).length,
    [securityLogs]
  );

  const tabButtons = (
    <div className="inline-flex flex-wrap items-center gap-2" role="tablist" aria-label="Audit log views">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'SECURITY'}
        onClick={() => setActiveTab('SECURITY')}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
          activeTab === 'SECURITY'
            ? 'bg-primary text-text-light shadow-xs'
            : 'bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary border border-border'
        }`}
      >
        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Security Audit &amp; Anomalies</span>
        {anomalyCount > 0 && (
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'SECURITY'
                ? 'bg-danger text-text-light'
                : 'bg-danger-light text-danger border border-danger/30'
            }`}
          >
            {anomalyCount}
          </span>
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'PRICING'}
        onClick={() => setActiveTab('PRICING')}
        className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
          activeTab === 'PRICING'
            ? 'bg-primary text-text-light shadow-xs'
            : 'bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary border border-border'
        }`}
      >
        <span>Pricing &amp; Labor Rates Audit</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'STOCK'}
        onClick={() => setActiveTab('STOCK')}
        className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
          activeTab === 'STOCK'
            ? 'bg-primary text-text-light shadow-xs'
            : 'bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary border border-border'
        }`}
      >
        <span>Inventory &amp; Stock Adjustments</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {activeTab === 'SECURITY' && (
        <section aria-label="Security Audit and Anomalies">
          <AuditLogsTable
            initialLogs={securityLogs}
            totalCount={securityTotal}
            tabSwitcher={tabButtons}
          />
        </section>
      )}
      {activeTab === 'PRICING' && (
        <section aria-labelledby="pricing-audit-heading">
          <PricingAuditPanel
            pricingLogs={pricingLogs}
            serviceRateLogs={serviceRateLogs}
            tabSwitcher={tabButtons}
          />
        </section>
      )}
      {activeTab === 'STOCK' && (
        <section aria-labelledby="stock-audit-heading">
          <StockAuditPanel
            initialLogs={stockLogs}
            initialMetrics={stockMetrics}
            initialTotal={stockTotal}
            tabSwitcher={tabButtons}
          />
        </section>
      )}
    </div>
  );
}
