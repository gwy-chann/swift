"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Search,
  UserCheck,
  Layers,
  AlertTriangle,
  CheckCircle2,
  X,
  LayoutGrid,
  List,
  RefreshCw,
  Filter,
} from "lucide-react";
import type { DetailedWorkOrder, WorkshopQueueSummary, WorkOrderLaborTask } from "@/lib/types/workshop";
import type { WorkOrderStatus } from "@/lib/types/service";
import type { OnShiftMechanic } from "@/lib/workshop/intake-dispatch-contracts";
import { usePunchStore } from "@/lib/store/punch-store";
import {
  fetchWorkshopOrdersAction,
  updateWorkshopOrderStatusAction,
  claimWorkOrderAction,
  assignMechanicAction,
  fetchOnShiftMechanicsAction,
  updateWorkOrderLaborTasksAction,
} from "@/lib/workshop/workshop-server-actions";
import { DANTE_REYES_PROFILE_ID, MOCK_SERVICE_BAYS } from "@/lib/workshop/workshop-mock-data";
import { normalizeProfileId } from "@/lib/staff/constants";
import { WorkshopQueueHeader } from "./workshop-queue-header";
import { WorkOrderCard } from "./work-order-card";
import { WorkOrderDetailDrawer } from "./work-order-detail-drawer";
import { WorkshopEmptyState } from "./workshop-empty-state";
import { useExecutiveRealtime } from "@/lib/analytics/use-executive-realtime";

const STATUS_FILTER_LABELS: Record<string, string> = {
  ALL: "All States",
  "IN PROGRESS": "In Progress",
  PENDING_PARTS: "Waiting Parts",
  QUEUED: "Queued",
  COMPLETED: "Completed",
};

interface WorkshopQueueClientProps {
  initialOrders: DetailedWorkOrder[];
  availableMechanics?: OnShiftMechanic[];
  isAdmin?: boolean;
}

function isOrderForMechanic(
  order: DetailedWorkOrder,
  currentMechanicId?: string,
  mechanicName?: string,
  currentProfileId?: string
): boolean {
  if (order.mechanicId && order.mechanicId === currentMechanicId) return true;
  if (
    Boolean(order.mechanicName) &&
    Boolean(mechanicName) &&
    order.mechanicName?.toLowerCase().trim() === mechanicName?.toLowerCase().trim()
  ) {
    return true;
  }
  if (!currentProfileId && Boolean(order.mechanicName?.toLowerCase().includes("dante"))) {
    return true;
  }
  return false;
}

function matchesStatus(
  status: WorkOrderStatus,
  selectedStatus: string,
  currentStaffRole: string,
  isAdmin: boolean,
  activeTab: string
): boolean {
  if (selectedStatus === "ALL") {
    if (currentStaffRole === "mechanic" || !isAdmin || activeTab === "my-jobs") {
      return status !== "COMPLETED" && status !== "CANCELLED";
    }
    return true;
  }
  return status === selectedStatus;
}

function matchesSearch(order: DetailedWorkOrder, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.toLowerCase();
  return (
    order.plateNumber.toLowerCase().includes(q) ||
    order.vehicleModel.toLowerCase().includes(q) ||
    order.orderNumber.toLowerCase().includes(q) ||
    order.customerName.toLowerCase().includes(q) ||
    order.serviceName.toLowerCase().includes(q)
  );
}

export function WorkshopQueueClient({
  initialOrders,
  availableMechanics = [],
  isAdmin: propIsAdmin,
}: Readonly<WorkshopQueueClientProps>) {
  const [orders, setOrders] = useState<DetailedWorkOrder[]>(initialOrders);
  const [liveMechanics, setLiveMechanics] = useState<OnShiftMechanic[]>(availableMechanics);
  const [activeTab, setActiveTab] = useState<"my-jobs" | "all-bays">("my-jobs");
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | WorkOrderStatus>("ALL");
  const [selectedBay, setSelectedBay] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "error" | "success" } | null>(null);

  const { currentStaff, currentStaffRole, isShiftActive, shiftStatus, currentProfileId } = usePunchStore();
  const isAdmin = propIsAdmin ?? (currentStaffRole === "admin");
  const isTimedIn = Boolean(isAdmin || (isShiftActive && shiftStatus === "on_shift"));
  const mechanicName = currentStaff || "Dante Reyes";
  const currentMechanicId = normalizeProfileId(currentProfileId) || currentProfileId || DANTE_REYES_PROFILE_ID;

  // Selected Order for Slide-over Drawer
  const selectedOrder = useMemo(() => {
    if (!selectedOrderId) return null;
    return orders.find((o) => o.id === selectedOrderId || o.orderNumber === selectedOrderId) || null;
  }, [orders, selectedOrderId]);

  // Dynamic bays list (deduplicated by both bay ID and normalized name; live DB bay names override mock labels)
  const baysList = useMemo(() => {
    const byId = new Map<string, { id: string; name: string }>();
    const seenNames = new Set<string>();

    const addUniqueBay = (id: string, rawName: string) => {
      const name = rawName.trim();
      const normalized = name.toLowerCase();
      if (!name || byId.has(id) || seenNames.has(normalized)) return;
      byId.set(id, { id, name });
      seenNames.add(normalized);
    };

    const overrideBayName = (existing: { id: string; name: string }, bayName: string) => {
      const normalized = bayName.toLowerCase();
      if (bayName === "Unassigned Bay" || existing.name === bayName || seenNames.has(normalized)) return;
      seenNames.delete(existing.name.toLowerCase());
      existing.name = bayName;
      seenNames.add(normalized);
    };

    for (const b of MOCK_SERVICE_BAYS) {
      addUniqueBay(b.id, b.name);
    }

    for (const item of orders) {
      const bayName = item.bayName?.trim();
      if (!bayName) continue;

      const existing = item.bayId ? byId.get(item.bayId) : undefined;
      if (existing) {
        overrideBayName(existing, bayName);
      } else {
        addUniqueBay(item.bayId || bayName, bayName);
      }
    }

    return Array.from(byId.values());
  }, [orders]);

  // Refresh Queue from Server
  const isRefreshingRef = React.useRef(false);

  const handleRefresh = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      const [res, mechs] = await Promise.all([
        fetchWorkshopOrdersAction(),
        fetchOnShiftMechanicsAction(),
      ]);
      if (res.success && res.data) {
        setOrders(res.data);
      }
      if (mechs.success && mechs.data) {
        setLiveMechanics(mechs.data);
      }
    } catch (err) {
      console.warn("[Workshop Queue] Transient error refreshing queue:", err);
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
    }
  }, []);

  // Listen for local POS checkout events to immediately sync queue
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePosCheckout = () => {
      void handleRefresh();
    };

    window.addEventListener("swift:pos:checkout", handlePosCheckout);
    window.addEventListener("swift:pos:workorder-created", handlePosCheckout);

    // Refresh when user returns to this tab
    const handleFocus = () => {
      void handleRefresh();
    };
    window.addEventListener("focus", handleFocus);

    // Periodic heartbeat to guarantee multi-tab synchronization
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void handleRefresh();
      }
    }, 10000);

    return () => {
      window.removeEventListener("swift:pos:checkout", handlePosCheckout);
      window.removeEventListener("swift:pos:workorder-created", handlePosCheckout);
      window.removeEventListener("focus", handleFocus);
      clearInterval(interval);
    };
  }, [handleRefresh]);

  // Real-time synchronization subscription on Supabase
  useExecutiveRealtime({
    enabled: true,
    onWorkOrderChange: (payload) => {
      setOrders((prev) => {
        const exists = prev.some(
          (ord) => ord.id === payload.id || ord.orderNumber === payload.order_number
        );

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rawPayload = payload as any;

        if (exists) {
          return prev.map((ord) => {
            if (ord.id === payload.id || ord.orderNumber === payload.order_number) {
              const incomingBayName: string | undefined =
                rawPayload.service_bays?.name || rawPayload.bay_name || undefined;
              const nextBayId = payload.bay_id !== undefined ? (payload.bay_id ?? null) : ord.bayId;
              let nextBayName = ord.bayName;
              if (incomingBayName) {
                nextBayName = incomingBayName;
              } else if (payload.bay_id === null) {
                nextBayName = "Unassigned Bay";
              }

              return {
                ...ord,
                bayId: nextBayId,
                bayName: nextBayName,
                mechanicId: payload.mechanic_id !== undefined ? payload.mechanic_id : ord.mechanicId,
                mechanicName: rawPayload.mechanic_name ?? ord.mechanicName,
                status: payload.status ?? ord.status,
                startedAt: payload.started_at ?? ord.startedAt,
                completedAt: payload.completed_at ?? ord.completedAt,
                notes: payload.notes ?? ord.notes,
                laborTasks: rawPayload.labor_tasks ?? rawPayload.laborTasks ?? ord.laborTasks,
                customerPhone: rawPayload.customer_phone ?? rawPayload.customerPhone ?? ord.customerPhone,
                updatedAt: payload.updated_at || ord.updatedAt || new Date().toISOString(),
              };
            }
            return ord;
          });
        }

        // Auto-provisioned work order inserted via POS bridge
        const newOrder: DetailedWorkOrder = {
          id: payload.id,
          orderNumber: payload.order_number,
          bayId: payload.bay_id ?? null,
          bayName: rawPayload.service_bays?.name || rawPayload.bay_name || "Unassigned Bay",
          customerName: payload.customer_name || "Walk-in Customer",
          customerPhone: rawPayload.customer_phone || rawPayload.customerPhone || "0917-000-0000",
          vehicleModel: payload.vehicle_model || "Motorcycle (General)",
          plateNumber: payload.plate_number || "FOR-REG",
          serviceCode: payload.service_code || "SRV-GEN-01",
          serviceName: payload.service_name || "Workshop Labor Service",
          mechanicId: payload.mechanic_id ?? null,
          mechanicName: rawPayload.mechanic_name || undefined,
          status: payload.status,
          estimatedDurationMinutes: payload.estimated_duration_minutes ?? 30,
          startedAt: payload.started_at ?? null,
          completedAt: payload.completed_at ?? null,
          notes: payload.notes ?? null,
          laborTasks: [
            {
              id: "1",
              description: `Execute ${payload.service_name || "scheduled repair service"}`,
              completed: false,
            },
          ],
          requiredParts: [],
          createdAt: payload.created_at || new Date().toISOString(),
          updatedAt: payload.updated_at || new Date().toISOString(),
        };

        return [newOrder, ...prev];
      });
    },
  });

  // Calculate Summary KPIs
  const summary: WorkshopQueueSummary = useMemo(() => {
    const activeJobs = orders.filter(
      (o) => o.status === "IN PROGRESS" || o.status === "QUEUED" || o.status === "PENDING_PARTS"
    );
    const myJobs = activeJobs.filter(
      (o) =>
        (o.mechanicId && o.mechanicId === currentMechanicId) ||
        (Boolean(o.mechanicName) &&
          Boolean(mechanicName) &&
          o.mechanicName?.toLowerCase().trim() === mechanicName.toLowerCase().trim()) ||
        (!currentProfileId && Boolean(o.mechanicName?.toLowerCase().includes("dante")))
    );
    const pendingParts = orders.filter((o) => o.status === "PENDING_PARTS");
    const completedToday = orders.filter((o) => o.status === "COMPLETED");
    const activeBays = orders.filter((o) => o.status === "IN PROGRESS" || o.status === "PENDING_PARTS");

    return {
      activeJobsCount: activeJobs.length,
      myJobsCount: myJobs.length,
      pendingPartsCount: pendingParts.length,
      completedTodayCount: completedToday.length,
      activeBaysCount: Math.min(4, activeBays.length),
      totalBaysCount: 4,
    };
  }, [orders, currentMechanicId, mechanicName, currentProfileId]);

  // Filter Orders based on Tab, Status, Bay, and Search Query
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (activeTab === "my-jobs" && !isOrderForMechanic(order, currentMechanicId, mechanicName, currentProfileId)) {
        return false;
      }
      if (!matchesStatus(order.status, selectedStatus, currentStaffRole, isAdmin, activeTab)) {
        return false;
      }
      if (selectedBay !== "ALL" && order.bayName !== selectedBay && order.bayId !== selectedBay) {
        return false;
      }
      return matchesSearch(order, searchQuery);
    });
  }, [orders, activeTab, selectedStatus, selectedBay, searchQuery, currentMechanicId, currentProfileId, mechanicName, currentStaffRole, isAdmin]);

  // Atomic Status Transition Handler
  async function handleStatusChange(orderId: string, newStatus: WorkOrderStatus) {
    if (!isTimedIn) {
      setToastMessage({
        text: "You must be timed in (on shift) to update work orders. Please clock in on the punch clock.",
        type: "error",
      });
      return;
    }

    setIsUpdating(true);
    const prevOrders = [...orders];
    const now = new Date().toISOString();

    // Optimistic UI Update
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId || ord.orderNumber === orderId) {
          return {
            ...ord,
            status: newStatus,
            startedAt: newStatus === "IN PROGRESS" && !ord.startedAt ? now : ord.startedAt,
            completedAt: newStatus === "COMPLETED" ? now : ord.completedAt,
            updatedAt: now,
          };
        }
        return ord;
      })
    );

    try {
      const res = await updateWorkshopOrderStatusAction(orderId, newStatus);
      if (!res.success) {
        console.warn("[Workshop Queue] Status update rejected, reverting:", res.error);
        setOrders(prevOrders);
        setToastMessage({
          text: res.error || "Failed to update work order status.",
          type: "error",
        });
      } else {
        const label = STATUS_FILTER_LABELS[newStatus] || newStatus;
        setToastMessage({
          text: `Status updated to "${label}".`,
          type: "success",
        });
      }
    } catch (err) {
      console.error("[Workshop Queue] Status update failed:", err);
      setOrders(prevOrders);
      setToastMessage({
        text: "Network error updating status.",
        type: "error",
      });
    } finally {
      setIsUpdating(false);
    }
  }

  // Diagnostic & Labor Checklist Persistence Handler (SIAA-124)
  const handleUpdateLaborTasks = useCallback(
    async (orderId: string, updatedTasks: WorkOrderLaborTask[]) => {
      const prevOrders = [...orders];
      const now = new Date().toISOString();

      // Optimistic state update in orders
      setOrders((prev) =>
        prev.map((ord) => {
          if (ord.id === orderId || ord.orderNumber === orderId) {
            return {
              ...ord,
              laborTasks: updatedTasks,
              updatedAt: now,
            };
          }
          return ord;
        })
      );

      try {
        const res = await updateWorkOrderLaborTasksAction(orderId, updatedTasks);
        if (!res.success) {
          console.warn("[Workshop Queue] Labor tasks update rejected, reverting:", res.error);
          setOrders(prevOrders);
          const errorMsg = res.error || "Failed to save checklist.";
          setToastMessage({
            text: errorMsg,
            type: "error",
          });
          throw new Error(errorMsg);
        }
      } catch (err) {
        console.error("[Workshop Queue] Labor tasks update failed:", err);
        setOrders(prevOrders);
        setToastMessage((prev) => {
          if (prev?.type === "error" && prev.text) {
            return prev;
          }
          return {
            text: err instanceof Error && err.message ? err.message : "Network error saving checklist.",
            type: "error",
          };
        });
        throw err;
      }
    },
    [orders]
  );

  // Admin Assign Mechanic Handler
  const handleAssignMechanic = useCallback(
    async (orderId: string, mechId: string, mechName: string) => {
      if (!isTimedIn) {
        setToastMessage({
          text: "You must be timed in (on shift) to assign mechanics. Please clock in on the punch clock.",
          type: "error",
        });
        return;
      }
      setIsUpdating(true);
      try {
        const res = await assignMechanicAction(orderId, mechId, mechName);
        if (res.success && res.data) {
          setOrders((prev) =>
            prev.map((ord) => (ord.id === orderId || ord.orderNumber === orderId ? res.data! : ord))
          );
          setToastMessage({
            text: `Successfully assigned to ${mechName}.`,
            type: "success",
          });
        }
      } catch (err) {
        console.error("[Workshop Queue] Failed to assign mechanic:", err);
      } finally {
        setIsUpdating(false);
      }
    },
    [isTimedIn]
  );

  // Claim Job Handler
  async function handleClaimJob(orderId: string) {
    if (!isTimedIn) {
      setToastMessage({
        text: "You must be timed in (on shift) to claim a job. Please clock in on the punch clock.",
        type: "error",
      });
      return;
    }

    setIsUpdating(true);
    const prevOrders = [...orders];
    const now = new Date().toISOString();

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId || ord.orderNumber === orderId) {
          return {
            ...ord,
            mechanicId: currentMechanicId,
            mechanicName: mechanicName,
            status: "QUEUED",
            updatedAt: now,
          };
        }
        return ord;
      })
    );

    try {
      const res = await claimWorkOrderAction(orderId, currentMechanicId, mechanicName, false);
      if (res.success && res.data) {
        setOrders((prev) =>
          prev.map((ord) =>
            ord.id === orderId ||
            ord.orderNumber === orderId ||
            ord.id === res.data!.id ||
            ord.orderNumber === res.data!.orderNumber
              ? (res.data as DetailedWorkOrder)
              : ord
          )
        );
        setToastMessage({
          text: `Job ${res.data.orderNumber} successfully claimed!`,
          type: "success",
        });
      } else {
        console.warn("[Workshop Queue] Claim job rejected, reverting:", res.error);
        setOrders(prevOrders);
        setToastMessage({
          text: res.error || "Failed to claim job. Please try again.",
          type: "error",
        });
      }
    } catch (err) {
      console.error("[Workshop Queue] Claim job failed:", err);
      setOrders(prevOrders);
      setToastMessage({
        text: "Network error claiming job. Please try again.",
        type: "error",
      });
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Off-Shift Attendance Guard Banner */}
      {!isTimedIn && (
        <div className="p-3 sm:px-4 bg-danger-light border border-danger/30 text-danger rounded-xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            <span>
              <strong>Shift Inactive:</strong> You are currently timed out. You must <strong>time in</strong> on the Punch Clock before claiming or completing work orders.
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

      {/* Action Toast Alert Notification */}
      {toastMessage && (
        <div
          className={`p-3 rounded-xl shadow-xs flex items-center justify-between text-xs animate-in fade-in ${
            toastMessage.type === "success"
              ? "bg-success-light border border-success/30 text-success"
              : "bg-danger-light border border-danger/30 text-danger"
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-xs opacity-70 hover:opacity-100 transition-opacity cursor-pointer ml-2"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Modern Filter & Search Bar - Styled to Match the UI */}
      <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 shadow-xs space-y-4">
        {/* Top Row: Search Input & Switchers */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by license plate, model, customer, chassis #..."
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-bg-base border border-border-subtle text-sm text-text-primary placeholder:text-text-muted focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Results count, view switcher, and refresh */}
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
            <span className="text-xs font-medium text-text-muted whitespace-nowrap">
              Showing <strong className="text-text-primary">{filteredOrders.length}</strong> jobs
            </span>

            <div className="flex items-center p-0.5 rounded-lg border border-border-subtle bg-bg-base">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`p-1.5 px-2 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-bg-surface text-primary shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
                title="Cards View"
              >
                <LayoutGrid className="w-4 h-4" />
                <span className="hidden md:inline">Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 px-2 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === "table"
                    ? "bg-bg-surface text-primary shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
                title="Table View"
              >
                <List className="w-4 h-4" />
                <span className="hidden md:inline">Table</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="p-1.5 px-2 rounded-lg border border-border-subtle bg-bg-base hover:bg-bg-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Refresh Queue"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-primary" : ""}`} />
              <span className="hidden md:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Bottom Row: My Active Jobs vs Workshop Bay Queue Tabs & Status Pills */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-3 border-t border-border-subtle/60">
          <div className="flex items-center gap-2 flex-wrap">
            {/* User's Original Tab Buttons: My Active Jobs vs Workshop Bay Queue */}
            <div className="flex items-center p-0.5 rounded-lg border border-border-subtle bg-bg-base shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("my-jobs")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "my-jobs"
                    ? "bg-primary text-white shadow-xs"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>My Active Jobs</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    activeTab === "my-jobs" ? "bg-white/20 text-white" : "bg-bg-surface text-text-muted border border-border-subtle"
                  }`}
                >
                  {summary.myJobsCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("all-bays")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "all-bays"
                    ? "bg-primary text-white shadow-xs"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Workshop Bay Queue</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    activeTab === "all-bays" ? "bg-white/20 text-white" : "bg-bg-surface text-text-muted border border-border-subtle"
                  }`}
                >
                  {currentStaffRole === "mechanic" || !isAdmin ? summary.activeJobsCount : orders.length}
                </span>
              </button>
            </div>

            {/* User's Original Status Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {(["ALL", "IN PROGRESS", "PENDING_PARTS", "QUEUED", "COMPLETED"] as const).map((st) => {
                const isActive = selectedStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStatus(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                      isActive
                        ? "bg-secondary text-white shadow-xs"
                        : "bg-bg-base text-text-secondary hover:text-text-primary border border-border-subtle hover:bg-bg-hover"
                    }`}
                  >
                    {STATUS_FILTER_LABELS[st] || st}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Bay Selector */}
          <div className="flex items-center gap-2 self-start lg:self-auto shrink-0">
            <Filter className="w-3.5 h-3.5 text-text-muted hidden sm:inline" />
            <select
              value={selectedBay}
              onChange={(e) => setSelectedBay(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-bg-base border border-border-subtle text-xs text-text-primary focus:outline-hidden focus:border-primary cursor-pointer"
            >
              <option value="ALL">All Workshop Bays</option>
              {baysList.map((bay) => (
                <option key={bay.id} value={bay.id}>
                  {bay.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* User's 4 KPIs in the modern UI Card Style */}
      <WorkshopQueueHeader summary={summary} />

      {/* Main View: Grid of Cards vs Table View */}
      {filteredOrders.length === 0 && (
        <WorkshopEmptyState
          tab={activeTab}
          statusFilter={selectedStatus}
          onResetFilters={() => {
            setSelectedStatus("ALL");
            setSelectedBay("ALL");
            setSearchQuery("");
          }}
          onSwitchToAllBays={() => {
            setActiveTab("all-bays");
            setSelectedStatus("ALL");
            setSelectedBay("ALL");
          }}
        />
      )}

      {filteredOrders.length > 0 && viewMode === "grid" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredOrders.map((order) => (
            <WorkOrderCard
              key={order.id}
              order={order}
              currentMechanicId={currentMechanicId}
              onInspect={(ord) => setSelectedOrderId(ord.id)}
              onStatusChange={handleStatusChange}
              onClaimJob={handleClaimJob}
              isUpdating={isUpdating}
              isTimedIn={isTimedIn}
            />
          ))}
        </div>
      )}

      {filteredOrders.length > 0 && viewMode !== "grid" && (
        <div className="bg-bg-surface border border-border-subtle rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-bg-base/80 border-b border-border-subtle text-xs font-bold text-text-muted uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-4 py-3">Vehicle / Plate</th>
                  <th scope="col" className="px-4 py-3">Customer</th>
                  <th scope="col" className="px-4 py-3">Service & Bay</th>
                  <th scope="col" className="px-4 py-3">Mechanic</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/60">
                {filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => setSelectedOrderId(order.id)}
                    className="hover:bg-bg-base/50 transition-colors cursor-pointer group"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-text-primary group-hover:text-primary transition-colors">
                        {order.plateNumber}
                      </div>
                      <div className="text-xs text-text-muted">{order.vehicleModel}</div>
                      <div className="text-[10px] font-mono text-text-muted">{order.orderNumber}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-text-primary">{order.customerName}</div>
                      <div className="text-xs text-text-muted">{order.customerPhone || "N/A"}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-text-primary line-clamp-1">{order.serviceName}</div>
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-medium bg-bg-base border border-border-subtle text-text-secondary">
                        {order.bayName || "Unassigned Bay"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {order.mechanicName ? (
                        <div className="flex items-center gap-1.5">
                          <div className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px]">
                            {order.mechanicName.charAt(0)}
                          </div>
                          <span className="font-semibold text-text-primary text-xs">{order.mechanicName}</span>
                        </div>
                      ) : (
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-bg-base border border-border-subtle text-text-primary">
                        {STATUS_FILTER_LABELS[order.status] || order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOrderId(order.id);
                        }}
                        className="px-2.5 py-1 rounded-md text-xs font-semibold bg-bg-base hover:bg-bg-hover text-text-primary border border-border-subtle cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inspect Work Order Detail Slide-Over Drawer */}
      <WorkOrderDetailDrawer
        order={selectedOrder}
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrderId(null)}
        onStatusChange={handleStatusChange}
        onUpdateLaborTasks={handleUpdateLaborTasks}
        isUpdating={isUpdating}
        isAdmin={isAdmin}
        isTimedIn={isTimedIn}
        availableMechanics={liveMechanics}
        onAssignMechanic={handleAssignMechanic}
      />
    </div>
  );
}
