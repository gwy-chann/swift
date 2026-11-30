'use client';

import React, { useState, useEffect, useTransition, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { SearchX, AlertCircle, AlertTriangle, Smartphone } from 'lucide-react';
import { lookupProductPriceAction } from '@/lib/staff/actions';
import type { ProductPriceCheckResult } from '@/lib/staff/types';
import { PriceScanCard } from '@/components/staff/pricecheck/price-scan-card';
import { MarginSimulator } from '@/components/staff/pricecheck/margin-simulator';
import { PriceScheduleTable } from '@/components/staff/pricecheck/price-schedule-table';
import { ActiveShiftGuardModal } from '@/components/pos/active-shift-guard-modal';
import { ScannerPairingModal } from '@/components/pos/scanner-pairing-modal';
import { usePosScannerChannel } from '@/lib/hooks/use-pos-scanner-channel';
import {
  createScannerSessionInfo,
  getScannerButtonClass,
  getScannerButtonLabel,
  type ScannerSessionInfo,
} from '@/lib/pos/scanner-session';
import { usePunchStore } from '@/lib/store/punch-store';
import { getRolePrimaryRoute } from '@/lib/staff/navigation';

export default function StaffPriceCheckPage() {
  const router = useRouter();
  const { isShiftActive, shiftStatus, currentStaff, currentStaffRole, currentPermissions } = usePunchStore();
  const isAdmin = currentStaffRole?.toLowerCase() === 'admin' || Boolean(currentPermissions?.can_manage_pricing);
  const isTimedIn = Boolean(isAdmin || (isShiftActive && shiftStatus === 'on_shift'));
  const isUnauthorizedRole = Boolean(
    currentStaffRole && currentStaffRole !== 'inventory_clerk' && currentStaffRole !== 'admin'
  );

  useEffect(() => {
    if (isUnauthorizedRole) {
      const { targetPath } = getRolePrimaryRoute(currentStaffRole);
      const notificationMessage =
        'Redirected: Item Code Price Check is restricted to inventory clerks and administrators.';
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('swift_staff_redirect_toast', notificationMessage);
        }
      } catch {}
      router.replace(targetPath);
    }
  }, [isUnauthorizedRole, currentStaffRole, router]);

  const [query, setQuery] = useState('YAM-NMAX-BL01');
  const [lookupResult, setLookupResult] = useState<ProductPriceCheckResult | null>(null);
  const [isSearching, startTransition] = useTransition();

  // Shift guard & Scanner pairing state (SIAA-118)
  const [isShiftGuardModalOpen, setIsShiftGuardModalOpen] = useState(false);
  const [isPairingModalOpen, setIsPairingModalOpen] = useState(false);
  const [scannerSession, setScannerSession] = useState<ScannerSessionInfo | null>(null);
  const [hasScannerDisconnected, setHasScannerDisconnected] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setScannerSession((prev) => prev || createScannerSessionInfo('INV-01'));
    });
  }, []);

  const handleRegenerateSession = useCallback(() => {
    const newSession = createScannerSessionInfo('INV-01');
    setScannerSession(newSession);
    setHasScannerDisconnected(false);
  }, []);

  const handleOpenPairingModal = useCallback(() => {
    if (!isTimedIn) {
      setIsShiftGuardModalOpen(true);
      return;
    }
    setIsPairingModalOpen(true);
  }, [isTimedIn]);

  const executeLookup = useCallback(
    (searchQuery: string) => {
      const trimmed = searchQuery.trim();
      if (!trimmed) {
        setLookupResult(null);
        return;
      }

      if (!isTimedIn) {
        setIsShiftGuardModalOpen(true);
        return;
      }

      startTransition(async () => {
        try {
          const res = await lookupProductPriceAction(trimmed);
          setLookupResult(res);
        } catch {
          setLookupResult({
            success: false,
            code: 'DATABASE_ERROR',
            error: 'Unable to query product price at this time.',
          });
        }
      });
    },
    [isTimedIn]
  );

  // Companion Phone Scanner Channel (SIAA-118)
  const { connectionState: scannerConnectionState, telemetry: scannerTelemetry } = usePosScannerChannel({
    sessionKey: scannerSession?.sessionKey,
    terminalId: 'INV-01',
    onBarcodeScanned: (code) => {
      if (!isTimedIn) {
        setIsShiftGuardModalOpen(true);
        return;
      }
      setQuery(code);
      executeLookup(code);
    },
    onDeviceConnected: () => {
      setHasScannerDisconnected(false);
    },
    onDeviceDisconnected: () => {
      setHasScannerDisconnected(true);
    },
  });

  // Debounced lookup on typing (100ms) only when timed in
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }

    if (!isTimedIn) {
      return;
    }

    const timer = setTimeout(() => {
      executeLookup(trimmed);
    }, 100);

    return () => clearTimeout(timer);
  }, [query, isTimedIn, executeLookup]);

  // Immediate lookup on Enter keypress (hardware barcode scanner carriage return)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isTimedIn) {
        setIsShiftGuardModalOpen(true);
        return;
      }
      executeLookup(query);
    }
  };

  const hasQuery = query.trim().length > 0;
  const matchedProduct = hasQuery && lookupResult?.success ? lookupResult.product : null;
  const showEmptyState = hasQuery && lookupResult && !lookupResult.success;

  if (isUnauthorizedRole) {
    const { targetPath } = getRolePrimaryRoute(currentStaffRole);
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center animate-in fade-in">
        <div className="p-4 rounded-full bg-secondary/10 text-secondary mb-4">
          <AlertCircle className="w-8 h-8 animate-pulse" />
        </div>
        <h2 className="text-lg font-bold text-text-primary mb-2">Redirecting to Authorized Tool</h2>
        <p className="text-sm text-text-muted max-w-md mb-4">
          Item Code Price Check is restricted to inventory clerks and administrators.
        </p>
        <button
          type="button"
          onClick={() => router.replace(targetPath)}
          className="px-4 py-2 rounded-md bg-secondary text-white font-medium text-xs hover:bg-secondary-hover cursor-pointer"
        >
          Proceed to Workspace
        </button>
      </div>
    );
  }

  return (
    <div
      id="view-staff-pricecheck"
      className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200"
    >
      {/* Off-Shift Attendance Guard Banner (SIAA-118) */}
      {!isTimedIn && (
        <div className="p-3 sm:px-4 bg-danger-light border border-danger/30 text-danger rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0 print:hidden animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            <span>
              <strong>Shift Inactive:</strong> You are currently timed out. You must <strong>time in</strong> on the Punch Clock before pairing a phone scanner or checking item prices.
            </span>
          </div>
          <Link
            href="/staff/clock"
            className="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-danger hover:text-white text-danger border border-danger/30 font-semibold text-xs shadow-xs transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
          >
            Go to Punch Clock
          </Link>
        </div>
      )}

      {/* Stockroom Price Checker Top Action Bar (SIAA-118) */}
      <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-bg-surface border border-border shrink-0 print:hidden shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-bold text-text-primary tracking-wide">
            Stockroom Price Checker
          </span>
          <span className="text-2xs px-2 py-0.5 rounded bg-bg-base text-text-muted font-mono border border-border">
            Terminal INV-01
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Pair Phone Scanner Action Button */}
          {isTimedIn && (
            <button
              type="button"
              onClick={handleOpenPairingModal}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${getScannerButtonClass(
                scannerConnectionState
              )}`}
              aria-label="Pair Phone Barcode Scanner"
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>
                {getScannerButtonLabel(
                  scannerConnectionState,
                  scannerTelemetry.lastPingLatencyMs
                )}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Scanner Disconnection Recovery Alert Banner */}
      {isTimedIn && hasScannerDisconnected && scannerConnectionState === 'DISCONNECTED' && (
        <div className="p-3 bg-warning-light border border-warning/30 rounded-lg flex items-center justify-between text-xs text-warning shrink-0 print:hidden shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Phone scanner disconnected. Click to re-pair or scan the terminal QR code again.</span>
          </div>
          <button
            type="button"
            onClick={handleOpenPairingModal}
            className="px-2.5 py-1 bg-warning text-white rounded font-medium hover:bg-warning/90 transition-colors cursor-pointer shrink-0"
          >
            Reconnect
          </button>
        </div>
      )}

      {/* 1. Barcode & SKU Lookup Scanner Box (mockup/staff.html lines 226-238) */}
      <div className="p-6 bg-bg-surface border border-border rounded-xl shadow-xs">
        {/* Input Bar with Instant Buttons */}
        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <input
              id="priceScanInput"
              name="priceScanInput"
              type="text"
              value={query}
              onChange={(e) => {
                const val = e.target.value;
                setQuery(val);
                if (!val.trim()) {
                  setLookupResult(null);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder="Enter SKU (e.g. YAM-NMAX-BL01, HON-CLK-CVTB) or scan barcode..."
              className="w-full py-3 px-4 bg-bg-input border-2 border-primary focus:ring-4 focus:ring-primary/20 rounded-xl font-mono text-base font-bold text-text-primary outline-hidden transition-all"
              autoFocus
            />
            {isSearching && (
              <div className="absolute right-3.5 top-3.5 flex items-center">
                <span className="w-2.5 h-2.5 rounded-full bg-primary animate-ping" />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isTimedIn) {
                setIsShiftGuardModalOpen(true);
                return;
              }
              executeLookup(query);
            }}
            className="px-5 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm transition-colors cursor-pointer shrink-0 shadow-xs"
          >
            Check Price
          </button>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setLookupResult(null);
            }}
            disabled={!hasQuery}
            className="px-5 py-3 rounded-xl bg-bg-base border border-border text-text-muted hover:text-text-primary hover:bg-bg-hover font-bold text-sm transition-colors cursor-pointer shrink-0 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Clear
          </button>
        </div>
      </div>

      {/* 2. Result Card Container (Scenario 1, 2, 3) */}
      {matchedProduct && (
        <div className="space-y-4">
          <PriceScanCard product={matchedProduct} />
          {/* Interactive Margin Simulator (Admin Only) */}
          {isAdmin && <MarginSimulator product={matchedProduct} />}
        </div>
      )}

      {/* 3. Empty State (Scenario 4) */}
      {showEmptyState && (
        <div
          id="priceScanResultBox"
          className="p-8 bg-bg-surface border border-danger/30 rounded-xl shadow-xs text-center space-y-2 animate-in fade-in duration-150"
        >
          <div className="w-12 h-12 mx-auto rounded-full bg-danger-light text-danger flex items-center justify-center">
            <SearchX className="w-6 h-6" />
          </div>
          <div className="text-base font-bold text-danger">
            {lookupResult.error || `No item found for barcode / code: "${query}"`}
          </div>
          <p className="text-xs text-text-muted max-w-md mx-auto">
            Please verify SKU formatting, scan an alternate product barcode, or select an item from the reference price schedule table below.
          </p>
        </div>
      )}

      {/* 4. Base Product Price Schedule Data Table (Scenario 4 & mockup/staff.html lines 240-270) */}
      <PriceScheduleTable
        onSelectSku={(sku) => {
          setQuery(sku);
          if (!isTimedIn) {
            setIsShiftGuardModalOpen(true);
            return;
          }
          executeLookup(sku);
        }}
        activeSku={matchedProduct?.sku}
      />

      {/* Active Shift Guard Modal (SIAA-118) */}
      <ActiveShiftGuardModal
        isOpen={isShiftGuardModalOpen}
        shiftStatus={shiftStatus}
        currentStaff={currentStaff}
        title={shiftStatus === 'break' ? 'Shift Currently on Break' : 'Active Shift Required to Check Prices'}
        subtitle="Stockroom Attendance & Inventory Verification Guard"
        description={
          shiftStatus === 'break'
            ? 'Your shift is currently paused on break. Resume your shift on the Punch Clock before performing barcode or item price lookups.'
            : 'You must time in on the Punch Clock before verifying product prices or pairing a mobile barcode scanner. Stockroom operations require an active, accountable shift.'
        }
        requirementNotice="Shift Time-In Requirement: Barcode price checks and inventory shelf verifications cannot be performed without an active shift. Navigate to the Punch Clock to record your shift punch."
        onClose={() => setIsShiftGuardModalOpen(false)}
      />

      {/* Scanner Pairing Modal (SIAA-118) */}
      <ScannerPairingModal
        isOpen={isPairingModalOpen}
        onClose={() => setIsPairingModalOpen(false)}
        sessionInfo={scannerSession}
        onRegenerateSession={handleRegenerateSession}
        connectionState={scannerConnectionState}
        telemetry={scannerTelemetry}
      />
    </div>
  );
}
