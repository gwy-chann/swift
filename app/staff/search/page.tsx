'use client';

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { PackageSearch, Search, MapPin, AlertCircle, AlertTriangle, X, SlidersHorizontal, Lock, Clock, Smartphone } from "lucide-react";
import { useInventoryStore } from "@/lib/store/inventory-store";
import { usePunchStore } from "@/lib/store/punch-store";
import { getProductsAction, adjustProductStockAction } from "@/lib/admin/product-actions";
import { useInventoryRealtime } from "@/lib/hooks/use-inventory-realtime";
import { StockAdjustmentModal } from "@/components/admin/inventory/stock-adjustment-modal";
import { ActiveShiftGuardModal } from "@/components/pos/active-shift-guard-modal";
import { ScannerPairingModal } from "@/components/pos/scanner-pairing-modal";
import { usePosScannerChannel } from "@/lib/hooks/use-pos-scanner-channel";
import {
  createScannerSessionInfo,
  getScannerButtonClass,
  getScannerButtonLabel,
  type ScannerSessionInfo,
} from "@/lib/pos/scanner-session";
import type { Product } from "@/lib/types/product";
import type { AdjustmentType } from "@/lib/inventory/stock-adjustment";
import { TablePagination, usePagination } from "@/components/common/table-pagination";

function getAdjustButtonTitle(isRestrictedRole: boolean, isMechanic: boolean, isTimedIn: boolean): string {
  if (isRestrictedRole) {
    return isMechanic
      ? "Mechanics are not allowed to adjust stock count"
      : "Cashiers are not allowed to adjust stock count";
  }
  if (!isTimedIn) {
    return "Time-in required: You must be on an active shift to adjust stock count";
  }
  return "Adjust physical stock count";
}

function getAdjustButtonClass(isRestrictedRole: boolean, isTimedIn: boolean): string {
  if (isRestrictedRole) {
    return "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-bg-base text-text-muted border border-border hover:border-danger/40 hover:text-danger hover:bg-danger/5 transition-colors cursor-pointer shadow-2xs";
  }
  if (!isTimedIn) {
    return "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-warning/10 text-warning border border-warning/30 hover:bg-warning/20 transition-colors cursor-pointer shadow-2xs";
  }
  return "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-primary-light text-primary border border-primary/20 hover:bg-primary hover:text-text-light transition-colors cursor-pointer shadow-2xs";
}

function renderAdjustIcon(isRestrictedRole: boolean, isTimedIn: boolean) {
  if (isRestrictedRole) {
    return <Lock className="w-3 h-3 text-text-muted" />;
  }
  if (!isTimedIn) {
    return <Clock className="w-3 h-3 text-warning" />;
  }
  return <SlidersHorizontal className="w-3 h-3" />;
}

function getToastClasses(type: "success" | "error" | "warning"): string {
  if (type === "success") {
    return "bg-success/10 text-success border-success/30";
  }
  if (type === "error") {
    return "bg-danger/10 text-danger border-danger/30";
  }
  return "bg-warning/10 text-warning border-warning/30";
}

export default function StaffSearchPage() {
  const punchState = usePunchStore();
  const roleLower = (punchState.currentStaffRole || "").toLowerCase().trim();
  const isInventoryClerk =
    roleLower === "inventory_clerk" ||
    roleLower === "inventory clerk" ||
    roleLower.includes("clerk") ||
    roleLower.includes("inventory") ||
    punchState.currentStaff === "Rico Santos";
  const isAdmin = roleLower === "admin";
  const isCashier =
    (roleLower === "cashier" || roleLower.includes("cashier") || punchState.currentStaff === "Mike Morales") &&
    !isInventoryClerk &&
    !isAdmin;
  const isMechanic =
    (roleLower === "mechanic" || roleLower.includes("mechanic") || punchState.currentStaff === "Dante Reyes") &&
    !isInventoryClerk &&
    !isAdmin;
  const isRestrictedRole = isCashier || isMechanic;
  const isTimedIn = Boolean(isAdmin || (punchState.isShiftActive && punchState.shiftStatus === "on_shift"));
  const canAdjustStock = Boolean(
    (isInventoryClerk ||
    isAdmin ||
    punchState.currentPermissions?.can_adjust_stock) &&
    !isRestrictedRole &&
    isTimedIn
  );
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [isAdjustSubmitting, setIsAdjustSubmitting] = useState(false);
  const [isRestrictedModalOpen, setIsRestrictedModalOpen] = useState(false);
  const [isShiftGuardModalOpen, setIsShiftGuardModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [category, setCategory] = useState("ALL");
  const [toastMessage, setToastMessage] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  // Shift guard & Scanner pairing state (SIAA-118)
  const [isPairingModalOpen, setIsPairingModalOpen] = useState(false);
  const [scannerSession, setScannerSession] = useState<ScannerSessionInfo | null>(null);
  const [hasScannerDisconnected, setHasScannerDisconnected] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setScannerSession((prev) => prev || createScannerSessionInfo("INV-01"));
    });
  }, []);

  const handleRegenerateSession = useCallback(() => {
    const newSession = createScannerSessionInfo("INV-01");
    setScannerSession(newSession);
    setHasScannerDisconnected(false);
  }, []);

  const handleOpenPairingModal = () => {
    if (!isTimedIn) {
      setIsShiftGuardModalOpen(true);
      return;
    }
    setIsPairingModalOpen(true);
  };

  // Companion Phone Scanner Channel (SIAA-118)
  const { connectionState: scannerConnectionState, telemetry: scannerTelemetry } = usePosScannerChannel({
    sessionKey: scannerSession?.sessionKey,
    terminalId: "INV-01",
    onBarcodeScanned: (code) => {
      if (!isTimedIn) {
        setIsShiftGuardModalOpen(true);
        return;
      }
      setSearchTerm(code);
    },
    onDeviceConnected: () => {
      setHasScannerDisconnected(false);
    },
    onDeviceDisconnected: () => {
      setHasScannerDisconnected(true);
    },
  });

  // Read stored redirect toast after mount to preserve SSR hydration match
  useEffect(() => {
    let timer: NodeJS.Timeout | undefined;
    try {
      if (typeof window !== "undefined") {
        const storedToast = sessionStorage.getItem("swift_staff_redirect_toast");
        if (storedToast) {
          sessionStorage.removeItem("swift_staff_redirect_toast");
          timer = setTimeout(() => {
            setToastMessage({ type: "warning", text: storedToast });
          }, 0);
        }
      }
    } catch {}
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);
  const { products, hydrateProducts, adjustStock, rollbackStock } = useInventoryStore();

  // Real-time synchronization with Supabase products table
  useInventoryRealtime();

  // Auto-dismiss redirect toast notification after 5 seconds
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  useEffect(() => {
    let isMounted = true;
    void getProductsAction()
      .then((fetched) => {
        if (isMounted && fetched.length > 0) {
          hydrateProducts(fetched);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch products:", err);
      });
    return () => {
      isMounted = false;
    };
  }, [hydrateProducts]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    set.add("ALL");
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((item) => {
      const matchCat = category === "ALL" || item.category === category;
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        Boolean(item.model?.toLowerCase().includes(q)) ||
        Boolean(item.location?.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [products, category, searchTerm]);

  const pagination = usePagination(filtered, 10);
  const { resetPage } = pagination;

  useEffect(() => {
    resetPage();
  }, [searchTerm, category, resetPage]);

  const handleRequestAdjustStock = (item: Product) => {
    setSelectedProduct(item);

    // 1. Shift time-in requirement: Staff must be timed in (on active shift) to adjust anything
    if (!isTimedIn) {
      setIsShiftGuardModalOpen(true);
      return;
    }

    // 2. Role restriction: Staff must stick to assigned roles; stock adjustments are strictly reserved for Inventory Clerks and Administrators
    if (isRestrictedRole || !canAdjustStock) {
      setIsRestrictedModalOpen(true);
      return;
    }

    // 3. Inventory clerks (and admins or users with stock adjustment permissions) manipulate stock directly
    setIsAdjustmentModalOpen(true);
  };

  const handleAdjustmentSubmit = async (params: {
    sku: string;
    type: AdjustmentType;
    delta: number;
    reason: string;
  }) => {
    if (!isTimedIn) {
      setIsAdjustmentModalOpen(false);
      setSelectedProduct(null);
      setIsShiftGuardModalOpen(true);
      return;
    }

    if (isRestrictedRole || !canAdjustStock) {
      setIsAdjustmentModalOpen(false);
      setSelectedProduct(null);
      setIsRestrictedModalOpen(true);
      return;
    }

    const clerkName = punchState.currentStaff || "Inventory Clerk";

    // 1. Instant Optimistic State Update (<16ms)
    const snapshot = adjustStock({
      sku: params.sku,
      type: params.type,
      units: params.delta,
      reason: params.reason,
      user: clerkName,
    });

    setIsAdjustSubmitting(true);

    try {
      // 2. Persist to PostgreSQL database & immutable audit logs via Server Action
      const result = await adjustProductStockAction({
        sku: params.sku,
        type: params.type,
        delta: params.delta,
        reason: params.reason,
        userName: clerkName,
      });

      if (result.success) {
        setToastMessage({
          type: "success",
          text: `Stock adjusted successfully for part ${params.sku} (${params.delta > 0 ? "+" : ""}${params.delta} units). New on-hand: ${result.newStock}.`,
        });
        setIsAdjustmentModalOpen(false);
        setSelectedProduct(null);
      } else {
        // Rollback on rejection (e.g. INSUFFICIENT_STOCK)
        rollbackStock({
          sku: params.sku,
          previousStock: snapshot.previousStock,
          logId: snapshot.logId,
        });
        setToastMessage({
          type: "error",
          text: `Failed to adjust stock: ${result.error || "Unknown database error"}`,
        });
      }
    } catch (err) {
      rollbackStock({
        sku: params.sku,
        previousStock: snapshot.previousStock,
        logId: snapshot.logId,
      });
      setToastMessage({
        type: "error",
        text: `Network error: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setIsAdjustSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3 rounded-lg border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-md shrink-0 ${getToastClasses(
            toastMessage.type
          )}`}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{toastMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-xs opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
            aria-label="Dismiss toast"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Off-Shift Attendance Guard Banner */}
      {!isTimedIn && !isRestrictedRole && (
        <div className="p-3 sm:px-4 bg-danger-light border border-danger/30 text-danger rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shrink-0 print:hidden animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            <span>
              <strong>Shift Inactive:</strong> You are currently timed out. You must <strong>time in</strong> on the Punch Clock before pairing a phone scanner or adjusting stock.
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

      {/* Stockroom Parts Catalog Top Action Bar (SIAA-118) */}
      <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-bg-surface border border-border shrink-0 print:hidden shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-bold text-text-primary tracking-wide">
            Stockroom Parts Catalog
          </span>
          <span className="text-2xs px-2 py-0.5 rounded bg-bg-base text-text-muted font-mono border border-border">
            Terminal INV-01
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Pair Phone Scanner Action Button */}
          {isTimedIn && !isRestrictedRole && (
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
      {isTimedIn && !isRestrictedRole && hasScannerDisconnected && scannerConnectionState === "DISCONNECTED" && (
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

      {/* Search & Filter Bar */}
      <div className="p-4 bg-bg-surface border border-border rounded-xl shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search Part, Model, or SKU for instant shelf location..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-bg-input border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-lg text-text-primary placeholder:text-text-muted outline-hidden"
            autoFocus
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full sm:w-64 py-2 px-3 text-xs bg-bg-input border border-border rounded-lg text-text-primary outline-hidden cursor-pointer"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === "ALL" ? "All Categories (Parts & Accessories)" : cat}
            </option>
          ))}
        </select>
      </div>

      {/* Stock & Location Table Card */}
      <div className="bg-bg-surface border border-border rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PackageSearch className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-text-primary">Warehouse Stock & Physical Location Navigator</h3>
          </div>
          <span className="text-xs text-text-muted">{filtered.length} matching items</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-bg-base/60 text-text-muted font-bold border-b border-border">
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Part / Accessory Name</th>
                <th className="py-3 px-4">Target Model</th>
                <th className="py-3 px-4">Physical Shelf Location</th>
                <th className="py-3 px-4 text-right">Available Stock</th>
                <th className="py-3 px-4 text-right">Retail Price</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pagination.paginatedItems.map((item) => (
                <tr key={item.sku} className="hover:bg-bg-hover transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-text-primary">{item.sku}</td>
                  <td className="py-3 px-4 font-semibold text-text-primary">{item.name}</td>
                  <td className="py-3 px-4 text-text-secondary">{item.model}</td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-secondary/15 text-secondary font-bold">
                      <MapPin className="w-3 h-3" />
                      <span>{item.location || "Floor Stock"}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-text-primary">{item.stock}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-primary">₱{item.retail.toFixed(2)}</td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => handleRequestAdjustStock(item)}
                      className={getAdjustButtonClass(isRestrictedRole, isTimedIn)}
                      title={getAdjustButtonTitle(isRestrictedRole, isMechanic, isTimedIn)}
                    >
                      {renderAdjustIcon(isRestrictedRole, isTimedIn)}
                      <span>Adjust Stock</span>
                    </button>
                  </td>
                </tr>
              ))}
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
          itemName="items"
        />
      </div>

      <StockAdjustmentModal
        isOpen={isAdjustmentModalOpen}
        product={selectedProduct}
        isSubmitting={isAdjustSubmitting}
        onClose={() => {
          setIsAdjustmentModalOpen(false);
          setSelectedProduct(null);
        }}
        onSubmit={handleAdjustmentSubmit}
      />

      {/* Role Restriction Validation Modal */}
      {isRestrictedModalOpen && (
        <dialog
          open
          aria-modal="true"
          aria-labelledby="role-restriction-title"
          onCancel={(e) => {
            e.preventDefault();
            setIsRestrictedModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs border-0 m-0 w-full h-full max-w-none max-h-none animate-in fade-in"
        >
          <div className="w-full max-w-md bg-bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="p-4 border-b border-border bg-bg-card flex items-center justify-between">
              <div>
                <h3 id="role-restriction-title" className="text-sm font-extrabold text-text-primary">
                  Adjustment Not Allowed
                </h3>
                <p className="text-[11px] text-text-muted font-medium">
                  {isMechanic ? "Mechanic" : "Cashier"} Role Permission Restriction
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRestrictedModalOpen(false)}
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="p-4 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger font-medium leading-relaxed">
                {isMechanic ? "Mechanics" : "Cashiers"} are not allowed to adjust stock count. Physical inventory adjustments are strictly reserved for <strong>Inventory Clerks</strong> and <strong>Administrators</strong>.
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setIsRestrictedModalOpen(false)}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-primary text-text-light hover:bg-primary-hover transition-colors cursor-pointer shadow-xs text-center"
                >
                  Understood
                </button>
              </div>
            </div>
          </div>
        </dialog>
      )}

      {/* Active Shift Guard Modal */}
      <ActiveShiftGuardModal
        isOpen={isShiftGuardModalOpen}
        shiftStatus={punchState.shiftStatus}
        currentStaff={punchState.currentStaff}
        title={punchState.shiftStatus === "break" ? "Shift Currently on Break" : "Active Shift Required to Adjust Stock"}
        subtitle="Staff Accountability & Inventory Audit Guard"
        description="You must clock in / time in on the Punch Clock before performing physical stock adjustments. All inventory counts, adjustments, and audit trails must be attributed to an active on-duty staff member."
        requirementNotice="Physical stock modifications cannot be made without an active on-duty shift. Navigate to the Punch Clock to record your shift punch."
        onClose={() => {
          setIsShiftGuardModalOpen(false);
          setSelectedProduct(null);
        }}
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
