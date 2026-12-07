import React from 'react';
import { getStockAdjustmentLogsAction } from '@/lib/admin/stock-audit-actions';
import { getPricingRulesAuditLogsAction } from '@/lib/admin/pricing-actions';
import { getServiceRateAuditLogsAction } from '@/lib/admin/service-actions';
import { getSecurityAuditLogsAction } from '@/lib/admin/audit-actions';
import { AuditLogsTabView } from '@/components/admin/logs/audit-logs-tab-view';

export const dynamic = 'force-dynamic';

export default async function AdminLogsPage() {
  const [stockResponse, pricingLogs, serviceRateLogs, securityResponse] = await Promise.all([
    getStockAdjustmentLogsAction({ limit: 50 }),
    getPricingRulesAuditLogsAction(50),
    getServiceRateAuditLogsAction(),
    getSecurityAuditLogsAction({ limit: 100 }),
  ]);

  const stockLogs = stockResponse.success ? stockResponse.logs : [];
  const stockMetrics = stockResponse.success
    ? stockResponse.metrics
    : {
        totalCount: 0,
        netDelta: 0,
        totalShrinkage: 0,
        totalIntake: 0,
      };
  const stockTotal = stockResponse.success ? stockResponse.total : 0;

  const securityLogs = securityResponse.success && securityResponse.data ? securityResponse.data : [];
  const securityTotal = securityResponse.success ? (securityResponse.totalCount ?? securityLogs.length) : 0;

  return (
    <div id="view-settings" className="space-y-6 animate-fadeIn">
      <AuditLogsTabView
        stockLogs={stockLogs}
        stockMetrics={stockMetrics}
        stockTotal={stockTotal}
        pricingLogs={pricingLogs}
        serviceRateLogs={serviceRateLogs}
        securityLogs={securityLogs}
        securityTotal={securityTotal}
      />
    </div>
  );
}
