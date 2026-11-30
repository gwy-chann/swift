'use client';

import React, { useState } from 'react';
import { Boxes, Tags } from 'lucide-react';
import { StockAuditPanel } from './stock-audit-panel';
import { PricingAuditPanel } from './pricing-audit-panel';
import type {
  StockAdjustmentLogEntry,
  StockAuditSummaryMetrics
} from '@/lib/types/stock-audit';
import type { PricingRulesAuditLog } from '@/lib/types/pricing';
import type { ServiceRateAuditLog } from '@/lib/types/service';

interface AuditLogsTabViewProps {
  stockLogs: StockAdjustmentLogEntry[];
  stockMetrics: StockAuditSummaryMetrics;
  stockTotal: number;
  pricingLogs: PricingRulesAuditLog[];
  serviceRateLogs: ServiceRateAuditLog[];
}

export function AuditLogsTabView({
  stockLogs,
  stockMetrics,
  stockTotal,
  pricingLogs,
  serviceRateLogs
}: AuditLogsTabViewProps) {
  const [activeTab, setActiveTab] = useState<'STOCK' | 'PRICING'>('PRICING');

  return (
    <div className="space-y-6">
      {/* Primary Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('PRICING')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'PRICING'
              ? 'bg-primary text-text-light shadow-xs'
              : 'bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary border border-border'
          }`}
        >
          <Tags className="w-3.5 h-3.5" />
          <span>Pricing & Labor Rates Audit</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-current">
            {pricingLogs.length + serviceRateLogs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('STOCK')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'STOCK'
              ? 'bg-primary text-text-light shadow-xs'
              : 'bg-bg-surface text-text-secondary hover:bg-bg-hover hover:text-text-primary border border-border'
          }`}
        >
          <Boxes className="w-3.5 h-3.5" />
          <span>Inventory & Stock Adjustments</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-current">
            {stockTotal}
          </span>
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'PRICING' ? (
        <section aria-labelledby="pricing-audit-heading">
          <PricingAuditPanel
            pricingLogs={pricingLogs}
            serviceRateLogs={serviceRateLogs}
          />
        </section>
      ) : (
        <section aria-labelledby="stock-audit-heading">
          <StockAuditPanel
            initialLogs={stockLogs}
            initialMetrics={stockMetrics}
            initialTotal={stockTotal}
          />
        </section>
      )}
    </div>
  );
}
