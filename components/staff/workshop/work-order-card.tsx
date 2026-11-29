"use client";

import React from "react";
import {
  Wrench,
  Clock,
  User,
  Phone,
  Play,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  HandMetal,
  Package,
} from "lucide-react";
import type { DetailedWorkOrder } from "@/lib/types/workshop";
import type { WorkOrderStatus } from "@/lib/types/service";

export interface WorkOrderCardProps {
  order: DetailedWorkOrder;
  currentMechanicId?: string;
  onInspect: (order: DetailedWorkOrder) => void;
  onStatusChange: (orderId: string, newStatus: WorkOrderStatus) => void;
  onClaimJob: (orderId: string) => void;
  isUpdating?: boolean;
  isTimedIn?: boolean;
}

function getStatusBadge(status: WorkOrderStatus): {
  bg: string;
  text: string;
  border: string;
  dot: string;
  label: string;
} {
  switch (status) {
    case "IN PROGRESS":
      return {
        bg: "bg-blue-500/10",
        text: "text-blue-600 dark:text-blue-400",
        border: "border-blue-500/20",
        dot: "bg-blue-500",
        label: "In Progress",
      };
    case "PENDING_PARTS":
      return {
        bg: "bg-red-500/10",
        text: "text-red-600 dark:text-red-400",
        border: "border-red-500/20",
        dot: "bg-red-500",
        label: "Waiting Parts",
      };
    case "COMPLETED":
      return {
        bg: "bg-emerald-500/10",
        text: "text-emerald-600 dark:text-emerald-400",
        border: "border-emerald-500/20",
        dot: "bg-emerald-500",
        label: "Completed",
      };
    case "QUEUED":
    default:
      return {
        bg: "bg-amber-500/10",
        text: "text-amber-600 dark:text-amber-400",
        border: "border-amber-500/20",
        dot: "bg-amber-500",
        label: "Queued",
      };
  }
}

function calculateElapsedMinutes(
  startedAt: string | Date | null | undefined,
  createdAt: string | Date | null | undefined
): number {
  const reference = startedAt || createdAt;
  if (!reference) return 0;
  const refMs = new Date(reference).getTime();
  const nowMs = Date.now();
  if (Number.isNaN(refMs) || refMs > nowMs) return 0;
  return Math.max(0, Math.round((nowMs - refMs) / 60000));
}

function getTimingSubtitle(order: DetailedWorkOrder, elapsedMinutes: number): React.ReactNode {
  if (order.status === "COMPLETED") {
    return (
      <span className="text-emerald-500 font-bold flex items-center gap-0.5 justify-end">
        <CheckCircle2 className="w-3 h-3" /> Released
      </span>
    );
  }
  if (order.status === "IN PROGRESS" && elapsedMinutes > order.estimatedDurationMinutes) {
    return (
      <span className="text-red-500 font-bold flex items-center gap-0.5 justify-end">
        <AlertTriangle className="w-3 h-3" /> Overdue
      </span>
    );
  }
  const remaining =
    typeof order.remainingMinutes === "number"
      ? order.remainingMinutes
      : Math.max(0, order.estimatedDurationMinutes - elapsedMinutes);
  return <span>~{remaining}m est. remaining</span>;
}

export function WorkOrderCard({
  order,
  currentMechanicId,
  onInspect,
  onStatusChange,
  onClaimJob,
  isUpdating = false,
  isTimedIn = true,
}: Readonly<WorkOrderCardProps>) {
  const isAssignedToMe = Boolean(currentMechanicId && order.mechanicId === currentMechanicId);
  const isUnassigned = !order.mechanicId;
  const statusBadge = getStatusBadge(order.status);
  const elapsedMinutes = calculateElapsedMinutes(order.startedAt, order.createdAt);

  const totalParts = order.requiredParts?.length ?? 0;
  const missingParts = order.requiredParts?.filter((p) => !p.isAvailable).length ?? 0;

  return (
    <div className="group relative bg-bg-surface border border-border-subtle hover:border-primary/50 rounded-xl p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between text-left">
      <div>
        {/* Top Header Row: Plate Number, Order Tag, Status Badge */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black text-text-primary group-hover:text-primary transition-colors tracking-tight">
                {order.plateNumber}
              </span>
              <span className="text-[11px] font-mono text-text-muted px-1.5 py-0.5 rounded bg-bg-base border border-border-subtle">
                {order.orderNumber}
              </span>
            </div>
            <div className="text-sm font-bold text-text-secondary mt-0.5">
              {order.vehicleModel}
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot} ${
                order.status === "IN PROGRESS" ? "animate-pulse" : ""
              }`}
            />
            {statusBadge.label}
          </span>
        </div>

        {/* Customer & Bay Row */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text-secondary mt-3 pt-3 border-t border-border-subtle/60">
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-text-muted" />
            <span className="font-semibold text-text-primary">{order.customerName}</span>
          </div>
          {order.customerPhone && (
            <div className="flex items-center gap-1.5 text-text-muted">
              <Phone className="w-3 h-3" />
              <span>{order.customerPhone}</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-bg-base border border-border-subtle text-text-secondary">
              {order.bayName || "Unassigned Bay"}
            </span>
          </div>
        </div>

        {/* Labor Service Box */}
        <div className="mt-3 space-y-1.5 bg-blue-50/60 dark:bg-blue-950/25 p-3 rounded-xl border border-blue-100/80 dark:border-blue-900/40">
          <div className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
            <Wrench className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="truncate">
              {order.serviceName?.startsWith("Labor:") ? order.serviceName : `Labor: ${order.serviceName}`}
            </span>
          </div>
          {order.notes && (
            <div className="text-xs text-text-muted line-clamp-2 italic">
              &quot;{order.notes}&quot;
            </div>
          )}
        </div>

        {/* Parts indicator if parts are attached */}
        {totalParts > 0 && (
          <div className="mt-2 text-[11px] flex items-center justify-between px-2 py-1 bg-bg-base border border-border-subtle rounded-lg text-text-secondary">
            <span className="flex items-center gap-1">
              <Package className="w-3 h-3 text-text-muted" />
              <span>Parts:</span>
            </span>
            {missingParts === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                {totalParts} in stock
              </span>
            ) : (
              <span className="text-amber-600 dark:text-amber-400 font-bold">
                {missingParts} item low/out
              </span>
            )}
          </div>
        )}

        {/* Mechanic Info & Elapsed Timing */}
        <div className="mt-3 pt-3 border-t border-border-subtle/60 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px]">
              {order.mechanicName ? order.mechanicName.charAt(0) : "?"}
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-text-muted tracking-wider">
                Mechanic
              </div>
              <div className="font-semibold text-text-primary truncate max-w-30">
                {order.mechanicName ? (
                  <>
                    <span>{order.mechanicName}</span>
                    {isAssignedToMe && (
                      <span className="text-primary font-bold ml-1">(You)</span>
                    )}
                  </>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-bold">Unassigned</span>
                )}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="flex items-center gap-1 justify-end font-semibold text-text-primary">
              <Clock className="w-3.5 h-3.5 text-text-muted" />
              <span>{elapsedMinutes}m elapsed</span>
            </div>
            <div className="text-[10px] text-text-muted mt-0.5">
              {getTimingSubtitle(order, elapsedMinutes)}
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="mt-4 pt-3 border-t border-border-subtle/60 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onInspect(order)}
          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-bg-base hover:bg-bg-hover text-text-secondary hover:text-text-primary border border-border-subtle flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span>Inspect</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1.5">
          {/* Claim Job (Unassigned & Queued) */}
          {isUnassigned && order.status === "QUEUED" && (
            <button
              type="button"
              disabled={isUpdating || !isTimedIn}
              onClick={() => onClaimJob(order.id)}
              title={!isTimedIn ? "You must be timed in (on shift) to claim a job" : "Claim this job"}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1 ${
                !isTimedIn
                  ? "bg-bg-muted text-text-muted border border-border cursor-not-allowed opacity-60"
                  : "bg-primary hover:bg-primary-hover text-white cursor-pointer disabled:opacity-50"
              }`}
            >
              <HandMetal className="w-3.5 h-3.5" />
              <span>Claim Job</span>
            </button>
          )}

          {/* Start Job (Assigned & Queued) */}
          {!isUnassigned && order.status === "QUEUED" && (
            <button
              type="button"
              disabled={isUpdating || !isTimedIn}
              onClick={() => onStatusChange(order.id, "IN PROGRESS")}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary hover:bg-primary-hover text-white shadow-xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              <span>Start Job</span>
            </button>
          )}

          {/* In Progress Actions: Parts & Complete */}
          {order.status === "IN PROGRESS" && (
            <>
              <button
                type="button"
                disabled={isUpdating || !isTimedIn}
                onClick={() => onStatusChange(order.id, "PENDING_PARTS")}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 border border-red-500/20 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                title="Mark Waiting for Parts"
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Parts</span>
              </button>

              <button
                type="button"
                disabled={isUpdating || !isTimedIn}
                onClick={() => onStatusChange(order.id, "COMPLETED")}
                title={!isTimedIn ? "You must be timed in (on shift) to complete a job" : "Mark as Completed"}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1 ${
                  !isTimedIn
                    ? "bg-bg-muted text-text-muted border border-border cursor-not-allowed opacity-60"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Complete</span>
              </button>
            </>
          )}

          {/* Pending Parts Actions: Resume & Complete */}
          {order.status === "PENDING_PARTS" && (
            <>
              <button
                type="button"
                disabled={isUpdating || !isTimedIn}
                onClick={() => onStatusChange(order.id, "IN PROGRESS")}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary hover:bg-primary-hover text-white shadow-xs transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3 h-3" />
                <span>Resume</span>
              </button>

              <button
                type="button"
                disabled={isUpdating || !isTimedIn}
                onClick={() => onStatusChange(order.id, "COMPLETED")}
                title={!isTimedIn ? "You must be timed in (on shift) to complete a job" : "Mark as Completed"}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1 ${
                  !isTimedIn
                    ? "bg-bg-muted text-text-muted border border-border cursor-not-allowed opacity-60"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Complete</span>
              </button>
            </>
          )}

          {/* Completed State */}
          {order.status === "COMPLETED" && (
            <span className="px-2.5 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 rounded-lg border border-emerald-500/20 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Done
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
