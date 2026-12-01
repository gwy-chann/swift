"use client";

import React, { useState } from "react";
import {
  X,
  Clock,
  CheckCircle2,
  Circle,
  UserCheck,
  AlertTriangle,
  Play,
  Loader2,
  AlertCircle,
} from "lucide-react";
import type { DetailedWorkOrder, WorkOrderLaborTask } from "@/lib/types/workshop";
import type { WorkOrderStatus } from "@/lib/types/service";
import type { OnShiftMechanic } from "@/lib/workshop/intake-dispatch-contracts";
import { updateWorkOrderLaborTasksAction } from "@/lib/workshop/workshop-server-actions";
import { calculateElapsedMinutes } from "@/lib/repairs/repairs-utils";

interface WorkOrderDetailDrawerProps {
  order: DetailedWorkOrder | null;
  isOpen: boolean;
  onClose: () => void;
  onStatusChange: (orderId: string, newStatus: WorkOrderStatus) => void;
  isUpdating?: boolean;
  isAdmin?: boolean;
  isTimedIn?: boolean;
  availableMechanics?: OnShiftMechanic[];
  onAssignMechanic?: (orderId: string, mechanicId: string, mechanicName: string) => void | Promise<void>;
  onUpdateLaborTasks?: (orderId: string, tasks: WorkOrderLaborTask[]) => void | Promise<void>;
}

interface DrawerActionButtonsProps {
  order: DetailedWorkOrder;
  isUpdating: boolean;
  isTimedIn: boolean;
  onClose: () => void;
  onStatusChange: (orderId: string, newStatus: WorkOrderStatus) => void;
}

function DrawerActionButtons({
  order,
  isUpdating,
  isTimedIn,
  onClose,
  onStatusChange,
}: Readonly<DrawerActionButtonsProps>) {
  if (order.status === "QUEUED") {
    return (
      <button
        type="button"
        disabled={isUpdating}
        onClick={() => {
          onStatusChange(order.id, "IN PROGRESS");
          onClose();
        }}
        className="px-5 py-2.5 rounded-lg text-xs font-bold bg-primary hover:bg-primary-hover text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
      >
        <Play className="w-3.5 h-3.5" />
        <span>Start Job</span>
      </button>
    );
  }

  if (order.status === "IN PROGRESS") {
    return (
      <>
        <button
          type="button"
          disabled={isUpdating}
          onClick={() => {
            onStatusChange(order.id, "PENDING_PARTS");
            onClose();
          }}
          className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-accent-light text-accent hover:bg-accent/20 border border-accent/30 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Wait for Parts</span>
        </button>

        <button
          type="button"
          disabled={isUpdating || !isTimedIn}
          onClick={() => {
            onStatusChange(order.id, "COMPLETED");
            onClose();
          }}
          title={!isTimedIn ? "You must be timed in (on shift) to complete a job" : "Complete Service"}
          className={`px-5 py-2.5 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 ${
            !isTimedIn
              ? "bg-bg-muted text-text-muted border border-border cursor-not-allowed opacity-60"
              : "bg-success hover:bg-success/90 text-white cursor-pointer disabled:opacity-50"
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Complete Service</span>
        </button>
      </>
    );
  }

  if (order.status === "PENDING_PARTS") {
    return (
      <>
        <button
          type="button"
          disabled={isUpdating}
          onClick={() => {
            onStatusChange(order.id, "IN PROGRESS");
            onClose();
          }}
          className="px-4 py-2.5 rounded-lg text-xs font-bold bg-primary hover:bg-primary-hover text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Resume Work</span>
        </button>

        <button
          type="button"
          disabled={isUpdating || !isTimedIn}
          onClick={() => {
            onStatusChange(order.id, "COMPLETED");
            onClose();
          }}
          title={!isTimedIn ? "You must be timed in (on shift) to complete a job" : "Complete Service"}
          className={`px-5 py-2.5 rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 ${
            !isTimedIn
              ? "bg-bg-muted text-text-muted border border-border cursor-not-allowed opacity-60"
              : "bg-success hover:bg-success/90 text-white cursor-pointer disabled:opacity-50"
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Complete Service</span>
        </button>
      </>
    );
  }

  if (order.status === "COMPLETED") {
    return (
      <span className="px-3.5 py-2 text-xs font-bold text-success bg-success-light rounded-lg border border-success/30 flex items-center gap-1.5">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Service Finished
      </span>
    );
  }

  return null;
}

const DEFAULT_TASKS: readonly WorkOrderLaborTask[] = [
  { id: "1", description: "Initial diagnostic & safety check", completed: false },
  { id: "2", description: "Execute scheduled repair service", completed: false },
  { id: "3", description: "Post-service road test & inspection", completed: false },
];

function useLaborTasksState(
  order: DetailedWorkOrder | null,
  onUpdateLaborTasks?: (orderId: string, tasks: WorkOrderLaborTask[]) => void | Promise<void>
) {
  const [tasks, setTasks] = useState<WorkOrderLaborTask[]>(
    () => (order?.laborTasks && order.laborTasks.length > 0 ? order.laborTasks : [...DEFAULT_TASKS])
  );
  const [prevOrderId, setPrevOrderId] = useState<string | undefined>(order?.id);
  const [prevLaborTasks, setPrevLaborTasks] = useState(order?.laborTasks);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  if (order && order.id !== prevOrderId) {
    setPrevOrderId(order.id);
    setPrevLaborTasks(order.laborTasks);
    setTasks(order.laborTasks && order.laborTasks.length > 0 ? order.laborTasks : [...DEFAULT_TASKS]);
    setSaveStatus("idle");
  } else if (order && order.laborTasks !== prevLaborTasks && saveStatus === "idle") {
    setPrevLaborTasks(order.laborTasks);
    if (order.laborTasks && order.laborTasks.length > 0) {
      setTasks(order.laborTasks);
    }
  }

  async function toggleTask(taskId: string) {
    if (!order) return;
    const previousTasks = tasks;
    const nextTasks = previousTasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            completed: !t.completed,
            completedAt: !t.completed ? new Date().toISOString() : undefined,
          }
        : t
    );
    setTasks(nextTasks);
    setSaveStatus("saving");

    try {
      if (onUpdateLaborTasks) {
        await onUpdateLaborTasks(order.id, nextTasks);
      } else {
        const res = await updateWorkOrderLaborTasksAction(order.id, nextTasks);
        if (!res.success) {
          throw new Error(res.error || "Failed to save checklist");
        }
      }
      setSaveStatus("saved");
      setTimeout(() => {
        setSaveStatus((current) => (current === "saved" ? "idle" : current));
      }, 2000);
    } catch (err) {
      console.error("[WorkOrderDetailDrawer] toggleTask error:", err);
      setTasks(previousTasks);
      setSaveStatus("error");
    }
  }

  return { tasks, saveStatus, toggleTask };
}

function LaborChecklistSection({
  tasks,
  saveStatus,
  canToggle,
  onToggleTask,
}: Readonly<{
  tasks: WorkOrderLaborTask[];
  saveStatus: "idle" | "saving" | "saved" | "error";
  canToggle: boolean;
  onToggleTask: (taskId: string) => void;
}>) {
  const completedTasksCount = tasks.filter((t) => t.completed).length;
  const taskProgressPercent = tasks.length > 0 ? Math.round((completedTasksCount / tasks.length) * 100) : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            Diagnostic &amp; Service Checklist ({completedTasksCount}/{tasks.length})
          </h3>
          {saveStatus === "saving" && (
            <span className="text-[10px] text-text-muted font-normal lowercase flex items-center gap-1 animate-pulse">
              <Loader2 className="w-3 h-3 animate-spin text-primary" />
              saving...
            </span>
          )}
          {saveStatus === "saved" && (
            <span className="text-[10px] text-success font-semibold lowercase flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-success" />
              saved
            </span>
          )}
          {saveStatus === "error" && (
            <span className="text-[10px] text-danger font-semibold lowercase flex items-center gap-1">
              <AlertCircle className="w-3 h-3 text-danger" />
              failed to save
            </span>
          )}
        </div>
        <span className="text-xs font-bold text-text-primary">{taskProgressPercent}%</span>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-bg-base h-2 rounded-full overflow-hidden border border-border-subtle">
        <div
          className="bg-emerald-500 h-full rounded-full transition-all duration-300"
          style={{ width: `${taskProgressPercent}%` }}
        />
      </div>

      {/* Task Items */}
      <div className="space-y-2">
        {tasks.length > 0 ? (
          tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              disabled={!canToggle}
              onClick={() => onToggleTask(task.id)}
              className={`w-full flex items-start gap-3 p-3 rounded-lg border text-xs text-left transition-colors ${
                task.completed
                  ? "bg-emerald-500/5 border-emerald-500/20 text-text-primary"
                  : "bg-bg-base border-border-subtle text-text-secondary"
              } ${canToggle ? "hover:border-primary/40 cursor-pointer" : "cursor-default"}`}
            >
              {task.completed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-text-muted shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <div className={task.completed ? "line-through text-text-muted" : "font-medium"}>
                  {task.description}
                </div>
                {task.notes && (
                  <div className="text-[11px] text-text-muted mt-1 italic">
                    Notes: {task.notes}
                  </div>
                )}
              </div>
            </button>
          ))
        ) : (
          <div className="text-xs text-text-muted italic p-3 bg-bg-base rounded-lg border border-border-subtle">
            No individual labor checklist items defined for this job.
          </div>
        )}
      </div>
    </div>
  );
}

export function WorkOrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onStatusChange,
  isUpdating = false,
  isAdmin = false,
  isTimedIn = true,
  onUpdateLaborTasks,
}: Readonly<WorkOrderDetailDrawerProps>) {
  const { tasks, saveStatus, toggleTask } = useLaborTasksState(order, onUpdateLaborTasks);

  if (!isOpen || !order) return null;

  const canToggle =
    order.status === "QUEUED" ||
    order.status === "IN PROGRESS" ||
    order.status === "PENDING_PARTS" ||
    isAdmin;
  const elapsedMinutes = calculateElapsedMinutes(order.startedAt, order.createdAt);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Dimmed Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300"
        aria-hidden="true"
      />

      {/* Slide-over Diagnostic Panel */}
      <div
        className="relative w-full max-w-2xl bg-bg-surface border-l border-border-subtle h-full shadow-2xl flex flex-col z-10 overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        {/* Drawer Header */}
        <div className="p-5 border-b border-border-subtle bg-bg-base flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="drawer-title" className="text-lg font-black text-text-primary tracking-tight">
                {order.plateNumber}
              </h2>
            </div>
            <div className="text-xs font-semibold text-text-secondary mt-0.5">
              {order.vehicleModel} &bull; Work Order #{order.orderNumber}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-surface border border-transparent hover:border-border-subtle transition-colors cursor-pointer"
            title="Close Drawer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Customer & Location Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-bg-base border border-border-subtle text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                Customer Name
              </span>
              <span className="font-bold text-text-primary mt-0.5 block">{order.customerName}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                Phone Contact
              </span>
              <span className="font-semibold text-text-primary mt-0.5 block">
                {order.customerPhone || "None Provided"}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                Assigned Service Bay
              </span>
              <span className="font-semibold text-primary mt-0.5 block">
                {order.bayName || "Unassigned"}
              </span>
            </div>
          </div>

          {/* Section: Mechanic Status & Duration */}
          <div className="p-4 rounded-xl border border-border-subtle bg-bg-base/50 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-primary" />
                <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  Assigned Mechanic
                </span>
              </div>
              <span className="text-xs font-semibold text-text-secondary">
                {order.mechanicName || "Unassigned Job"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-border-subtle/60">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-text-muted" />
                <div>
                  <div className="text-[10px] text-text-muted">Elapsed Time on Job</div>
                  <div className="font-bold text-text-primary">{elapsedMinutes} mins</div>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-text-muted">Target Service Duration</div>
                <div className="font-bold text-text-primary">
                  {order.estimatedDurationMinutes} mins estimated
                </div>
              </div>
            </div>
          </div>

          {/* Section: Diagnostic & Service Checklist */}
          <LaborChecklistSection
            tasks={tasks}
            saveStatus={saveStatus}
            canToggle={canToggle}
            onToggleTask={toggleTask}
          />

          {/* Section: Mechanic Floor Notes & Observations */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
              Diagnostic Notes &amp; Observations
            </h3>
            <div className="p-4 rounded-xl bg-bg-base border border-border-subtle text-xs text-text-secondary leading-relaxed">
              {order.notes ? (
                <p>&ldquo;{order.notes}&rdquo;</p>
              ) : (
                <p className="text-text-muted italic">No floor observations recorded yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Drawer Action Footer */}
        <div className="p-5 border-t border-border-subtle bg-bg-base flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg text-xs font-bold bg-bg-surface hover:bg-bg-hover text-text-secondary border border-border-subtle transition-colors cursor-pointer"
          >
            Close
          </button>

          <div className="flex items-center gap-2.5">
            <DrawerActionButtons
              order={order}
              isUpdating={isUpdating}
              isTimedIn={isTimedIn}
              onClose={onClose}
              onStatusChange={onStatusChange}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
