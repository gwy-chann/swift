'use client';

import React, { useMemo, useState, useTransition } from 'react';
import {
  ShieldAlert,
  Download,
  Search,
  RefreshCw,
  Info,
  AlertTriangle,
  Shield,
  Tag,
  X,
  RotateCcw,
} from 'lucide-react';
import type {
  SecurityAuditLog,
  AuditLogSeverity,
  SecurityEventTypeCode,
} from '@/lib/types/audit';
import {
  getSecurityAuditLogsAction,
  exportSecurityAuditLogsAction,
} from '@/lib/admin/audit-actions';
import {
  CANONICAL_SECURITY_EVENT_TYPES,
  SECURITY_EVENT_TAXONOMY,
  detectSecurityAnomalies,
  isHighSeverityAnomalyEvent,
  resolveSecurityEventType,
  resolveTargetResource,
} from '@/lib/security/audit-taxonomy';
import { TablePagination, usePagination } from '@/components/common/table-pagination';

interface AuditLogsTableProps {
  readonly initialLogs: SecurityAuditLog[];
  readonly totalCount?: number;
  readonly tabSwitcher?: React.ReactNode;
}

export function AuditLogsTable({
  initialLogs,
  totalCount: initialTotal,
  tabSwitcher,
}: Readonly<AuditLogsTableProps>) {
  const [logs, setLogs] = useState<SecurityAuditLog[]>(initialLogs);
  const [totalCount, setTotalCount] = useState<number>(initialTotal ?? initialLogs.length);
  const [selectedSeverity, setSelectedSeverity] = useState<AuditLogSeverity | 'all'>('all');
  const [selectedEventType, setSelectedEventType] = useState<SecurityEventTypeCode | 'all'>('all');
  const [anomaliesOnly, setAnomaliesOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isPending, startTransition] = useTransition();
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'json' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const pagination = usePagination(logs, 10);

  const anomalyAlerts = useMemo(
    () => detectSecurityAnomalies(logs, { repeatThreshold: 2 }),
    [logs]
  );

  const highSeverityCount = useMemo(
    () => logs.filter((log) => isHighSeverityAnomalyEvent(log)).length,
    [logs]
  );

  const warningCount = useMemo(
    () => logs.filter((log) => log.severity === 'warning').length,
    [logs]
  );

  const infoCount = useMemo(
    () => logs.filter((log) => log.severity === 'info').length,
    [logs]
  );

  const isFiltered =
    searchQuery.trim().length > 0 ||
    selectedSeverity !== 'all' ||
    selectedEventType !== 'all' ||
    anomaliesOnly;

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSeverity('all');
    setSelectedEventType('all');
    setAnomaliesOnly(false);
    pagination.resetPage();
    handleFilterChange('all', 'all', false, '');
  };

  const handleFilterChange = (
    severity: AuditLogSeverity | 'all',
    eventType: SecurityEventTypeCode | 'all',
    onlyAnomalies: boolean,
    search: string
  ) => {
    setLoadError(null);
    startTransition(async () => {
      const res = await getSecurityAuditLogsAction({
        severity,
        eventType,
        anomaliesOnly: onlyAnomalies,
        searchQuery: search,
      });
      if (res.success && res.data) {
        setLogs(res.data);
        if (typeof res.totalCount === 'number') {
          setTotalCount(res.totalCount);
        }
      } else if (!res.success && res.error) {
        setLoadError(res.error);
      }
    });
  };

  const handleRefresh = () => {
    handleFilterChange(selectedSeverity, selectedEventType, anomaliesOnly, searchQuery);
  };

  const handleInspectAnomaly = (eventType: SecurityEventTypeCode) => {
    setSelectedEventType(eventType);
    setSelectedSeverity('all');
    setAnomaliesOnly(false);
    handleFilterChange('all', eventType, false, searchQuery);
  };

  const handleExport = async (format: 'csv' | 'json') => {
    setExportingFormat(format);
    setExportError(null);
    try {
      const data = await exportSecurityAuditLogsAction({
        severity: selectedSeverity,
        eventType: selectedEventType,
        anomaliesOnly,
        searchQuery,
        format,
      });

      const mimeType =
        format === 'json'
          ? 'application/json;charset=utf-8;'
          : 'text/csv;charset=utf-8;';
      const extension = format === 'json' ? 'json' : 'csv';
      const blob = new Blob([data], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `swift-security-audit-logs-${new Date().toISOString().slice(0, 10)}.${extension}`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'Export denied. Please verify administrator permissions and quota.'
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const renderSeverityBadge = (severity: AuditLogSeverity) => {
    switch (severity) {
      case 'security_alert':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-danger-light text-danger border border-danger/30">
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            Security Alert
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-light text-accent border border-accent/30">
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Warning
          </span>
        );
      case 'info':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-info-light text-info border border-info/30">
            <Info className="w-3.5 h-3.5" aria-hidden="true" />
            Info
          </span>
        );
    }
  };

  const renderEventTypeBadge = (log: SecurityAuditLog) => {
    const eventType = resolveSecurityEventType(log);
    const meta = SECURITY_EVENT_TAXONOMY[eventType];
    let badgeClass = 'bg-primary-light text-primary border-primary-border';
    if (meta.isHighSeverityAnomaly) {
      badgeClass = 'bg-danger-light text-danger border-danger/40';
    } else if (eventType === 'GENERAL') {
      badgeClass = 'bg-bg-surface text-text-secondary border-border';
    }

    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${badgeClass}`}
        title={meta.label}
      >
        <Tag className="w-3 h-3" aria-hidden="true" />
        {eventType}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Filter & Search Action Toolbar (Unified Card Style with Tabs) */}
      <div className="p-4 rounded-lg bg-bg-card border border-border flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-xs">
        {/* Search Input Box (Left Side) */}
        <div className="relative flex-1 min-w-50">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-muted">
            <Search className="w-4 h-4" aria-hidden="true" />
          </div>
          <input
            type="text"
            aria-label="Search security audit logs"
            placeholder="Search actor, action, IP, target..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              pagination.resetPage();
              handleFilterChange(
                selectedSeverity,
                selectedEventType,
                anomaliesOnly,
                e.target.value
              );
            }}
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-bg-input text-text-primary rounded-md border border-border focus:outline-hidden focus:border-border-focus focus:ring-1 focus:ring-border-focus placeholder:text-text-muted transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                pagination.resetPage();
                handleFilterChange(selectedSeverity, selectedEventType, anomaliesOnly, '');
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

          {/* Severity Filter Dropdown */}
          <div className="relative flex-1 sm:flex-initial">
            <select
              id="securityAuditSeverityFilter"
              aria-label="Filter by severity"
              value={selectedSeverity}
              onChange={(e) => {
                const val = e.target.value as AuditLogSeverity | 'all';
                setSelectedSeverity(val);
                pagination.resetPage();
                handleFilterChange(val, selectedEventType, anomaliesOnly, searchQuery);
              }}
              className="w-full sm:w-auto px-3 py-2 text-xs sm:text-sm bg-bg-input text-text-primary rounded-md border border-border focus:outline-hidden focus:border-border-focus focus:ring-1 focus:ring-border-focus cursor-pointer transition-colors"
            >
              <option value="all">All Severities</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="security_alert">Security Alert</option>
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
            <span className="text-xs font-semibold">Total Security Audits</span>
            <Shield className="w-4 h-4 text-primary" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black font-mono text-text-primary">
            {totalCount}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Immutable, tamper-evident audit entries recorded
          </p>
        </div>

        <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">High-Severity Alerts</span>
            <ShieldAlert className="w-4 h-4 text-danger" aria-hidden="true" />
          </div>
          <div
            className={`text-2xl font-black font-mono ${
              highSeverityCount > 0 ? 'text-danger' : 'text-text-primary'
            }`}
          >
            {highSeverityCount}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Lockouts, RBAC denials &amp; critical anomalies
          </p>
        </div>

        <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Warning Events</span>
            <AlertTriangle className="w-4 h-4 text-accent" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black font-mono text-text-primary">
            {warningCount}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Policy changes &amp; elevated-risk activity
          </p>
        </div>

        <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-semibold">Operational Logs</span>
            <Info className="w-4 h-4 text-success" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black font-mono text-success">
            {infoCount}
          </div>
          <p className="text-[11px] text-text-secondary mt-1">
            Routine session &amp; terminal audit trails
          </p>
        </div>
      </div>

      {/* High-Severity Anomaly Alert Banner */}
      {anomalyAlerts.length > 0 && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl bg-danger-light border border-danger/30 p-4 space-y-2.5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-danger font-bold text-sm">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                High-Severity Security Anomalies Detected ({anomalyAlerts.length} active alert
                {anomalyAlerts.length === 1 ? '' : 's'})
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAnomaliesOnly(true);
                setSelectedEventType('all');
                setSelectedSeverity('all');
                pagination.resetPage();
                handleFilterChange('all', 'all', true, searchQuery);
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-danger text-text-light hover:opacity-90 transition-opacity cursor-pointer"
            >
              Show All Anomalies ({highSeverityCount})
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {anomalyAlerts.map((alert) => (
              <div
                key={alert.eventType}
                className="rounded-lg bg-bg-card border border-danger/30 p-3 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-danger-light text-danger border border-danger/30">
                      {alert.eventType}
                    </span>
                    <span className="text-xs font-bold text-danger">
                      {alert.count} events
                    </span>
                  </div>
                  <p className="text-xs text-text-primary font-medium">{alert.summary}</p>
                  <p className="text-[11px] text-text-secondary truncate">
                    Actors: {alert.actors.join(', ') || 'Unknown'}
                  </p>
                  {alert.terminalIps.length > 0 && (
                    <p className="text-[11px] font-mono text-text-muted truncate">
                      IPs: {alert.terminalIps.join(', ')}
                    </p>
                  )}
                  {alert.targetResources.length > 0 && (
                    <p className="text-[11px] font-mono text-text-secondary truncate">
                      Targets: {alert.targetResources.join(', ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-border">
                  <span className="text-[10px] font-mono text-text-muted">
                    Latest: {alert.latestTimestamp}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleInspectAnomaly(alert.eventType)}
                    className="text-[11px] font-semibold text-danger hover:underline cursor-pointer"
                  >
                    Filter Events
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Main Audit Table Card */}
      <div className="bg-bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        {/* Compact Secondary Controls & Export Header */}
        <div className="px-4 py-3 border-b border-border bg-bg-surface flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Event Type Filter Dropdown */}
            <div className="relative flex items-center">
              <Tag
                className="w-3.5 h-3.5 absolute left-2.5 text-text-muted pointer-events-none"
                aria-hidden="true"
              />
              <select
                aria-label="Filter by security event type"
                value={selectedEventType}
                onChange={(e) => {
                  const val = e.target.value as SecurityEventTypeCode | 'all';
                  setSelectedEventType(val);
                  pagination.resetPage();
                  handleFilterChange(selectedSeverity, val, anomaliesOnly, searchQuery);
                }}
                className="pl-8 pr-7 py-1.5 text-xs rounded-md bg-bg-input border border-border text-text-primary focus:outline-hidden focus:border-border-focus cursor-pointer appearance-none"
              >
                <option value="all">All Event Types</option>
                {CANONICAL_SECURITY_EVENT_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {SECURITY_EVENT_TAXONOMY[code].label} ({code})
                  </option>
                ))}
                <option value="GENERAL">Operational Event (GENERAL)</option>
              </select>
            </div>

            {/* Anomalies Only Toggle */}
            <button
              type="button"
              aria-pressed={anomaliesOnly}
              onClick={() => {
                const next = !anomaliesOnly;
                setAnomaliesOnly(next);
                pagination.resetPage();
                handleFilterChange(selectedSeverity, selectedEventType, next, searchQuery);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer border ${
                anomaliesOnly
                  ? 'bg-danger text-text-light border-danger'
                  : 'bg-bg-input text-text-secondary hover:text-text-primary border-border'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              Anomalies Only
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isPending}
              aria-label="Refresh security audit logs"
              title="Refresh logs"
              className="p-1.5 rounded-md border border-border bg-bg-card hover:bg-bg-hover text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isPending ? 'animate-spin' : ''}`} />
            </button>

            <button
              id="exportSecurityLogCsvBtn"
              type="button"
              onClick={() => handleExport('csv')}
              disabled={exportingFormat !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-primary hover:bg-primary-hover text-text-light transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
              title="Download CSV compliance log"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {exportingFormat === 'csv' ? 'Exporting...' : 'Export CSV'}
            </button>

            <button
              id="exportSecurityLogJsonBtn"
              type="button"
              onClick={() => handleExport('json')}
              disabled={exportingFormat !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-bg-card hover:bg-bg-hover text-text-primary border border-border transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
              title="Download JSON compliance audit trail"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {exportingFormat === 'json' ? 'Exporting...' : 'Export JSON'}
            </button>
          </div>
        </div>

        {(exportError || loadError) && (
          <div
            role="alert"
            aria-live="assertive"
            className="px-4 py-3 bg-danger-light text-danger border-b border-danger/30 text-xs font-semibold flex items-center justify-between gap-2"
          >
            <span>{exportError || loadError}</span>
            <button
              type="button"
              onClick={() => {
                setExportError(null);
                setLoadError(null);
              }}
              className="underline hover:opacity-80 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Responsive Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-bg-base/75 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Event Type &amp; Severity</th>
                <th className="py-3 px-4">Target Resource</th>
                <th className="py-3 px-4">Action Taken</th>
                <th className="py-3 px-4">Terminal IP</th>
              </tr>
            </thead>
            <tbody id="auditLogsBody" className="divide-y divide-border text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-text-muted">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Shield className="w-8 h-8 text-text-muted/60" aria-hidden="true" />
                      <p className="font-medium text-text-secondary">
                        No security audit records found
                      </p>
                      <p className="text-[11px]">
                        Try adjusting your search query, event type, or severity filter.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                pagination.paginatedItems.map((log) => {
                  const isAnomaly = isHighSeverityAnomalyEvent(log);
                  const targetResource = resolveTargetResource(log);
                  return (
                    <tr
                      key={log.id}
                      className={
                        isAnomaly
                          ? 'bg-danger-light/25 hover:bg-danger-light/40 transition-colors'
                          : 'hover:bg-bg-hover/60 transition-colors'
                      }
                    >
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-text-secondary">
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-4 font-semibold text-text-primary whitespace-nowrap">
                        {log.userEmail}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {renderEventTypeBadge(log)}
                          {renderSeverityBadge(log.severity)}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-text-secondary">
                        {targetResource}
                      </td>
                      <td className="py-3 px-4 text-text-primary leading-relaxed max-w-md">
                        {log.action}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-text-muted">
                        {log.terminalIp ?? '—'}
                      </td>
                    </tr>
                  );
                })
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
          itemName="audit logs"
        />
      </div>
    </div>
  );
}
