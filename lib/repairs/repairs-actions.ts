'use server';

import type { DetailedWorkOrder } from '../types/workshop.ts';
import type {
  AdminMotorRepairItem,
  RepairsDashboardKpiSummary,
  RepairsActionResult,
  AdminReassignMechanicInput,
} from './repairs-contracts.ts';
import { AdminReassignMechanicSchema } from './repairs-contracts.ts';
import {
  fetchWorkshopOrdersAction,
  fetchServiceBaysAction,
  updateWorkOrderAssignmentAction,
  getInMemoryWorkOrders,
} from '../workshop/workshop-actions.ts';
import { logSecurityEventAction } from '../admin/audit-actions.ts';
import { mapToAdminMotorRepairItem, computeRepairsKpiSummary } from './repairs-utils.ts';
import { requireActionSession, sanitizeActionError } from '../security/api-guard.ts';

async function safeRevalidatePaths(): Promise<void> {
  try {
    const { revalidatePath } = await import('next/cache');
    revalidatePath('/admin/repairs');
    revalidatePath('/staff/work-orders');
    revalidatePath('/admin');
  } catch {
    // Revalidation not active in pure unit test runner
  }
}

/**
 * Server action to fetch all active repair work orders and calculate live dashboard KPIs.
 */
export async function fetchAdminRepairsAction(): Promise<
  RepairsActionResult<{ items: AdminMotorRepairItem[]; summary: RepairsDashboardKpiSummary }>
> {
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return {
      success: false,
      error: auth.error,
    };
  }

  try {
    const [ordersResult, baysResult] = await Promise.all([
      fetchWorkshopOrdersAction(),
      fetchServiceBaysAction(),
    ]);
    const rawOrders: DetailedWorkOrder[] = ordersResult.success && ordersResult.data
      ? ordersResult.data
      : getInMemoryWorkOrders();
    const totalBays = baysResult.success && baysResult.data && baysResult.data.length > 0
      ? baysResult.data.length
      : 4;

    const items = rawOrders.map(mapToAdminMotorRepairItem);
    const summary = computeRepairsKpiSummary(items, totalBays);

    return {
      success: true,
      data: {
        items,
        summary,
      },
    };
  } catch (error) {
    const sanitized = sanitizeActionError(error, {
      action: 'fetchAdminRepairsAction',
      code: 'REPAIRS_FETCH_FAILED',
      userMessage: 'Fallback to memory store',
    });
    const fallbackItems = getInMemoryWorkOrders().map(mapToAdminMotorRepairItem);
    return {
      success: true,
      data: {
        items: fallbackItems,
        summary: computeRepairsKpiSummary(fallbackItems),
      },
      error: sanitized.error,
    };
  }
}

/**
 * Server action for administrative reassignment of a repair job to an on-shift mechanic.
 */
export async function reassignMotorRepairMechanicAction(
  rawInput: AdminReassignMechanicInput
): Promise<RepairsActionResult<AdminMotorRepairItem>> {
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return {
      success: false,
      error: auth.error,
    };
  }

  const parsed = AdminReassignMechanicSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Invalid reassignment parameters',
    };
  }

  const { workOrderId, orderNumber, mechanicId, mechanicName, bayId, bayName, reason } = parsed.data;
  const hasMechanicUpdate = Boolean(mechanicId?.trim()) && Boolean(mechanicName?.trim());
  const hasBayUpdate = bayId !== undefined;

  try {
    // Execute workshop mechanic and/or bay assignment
    const assignResult = await updateWorkOrderAssignmentAction(workOrderId, {
      mechanicId: hasMechanicUpdate ? mechanicId : undefined,
      mechanicName: hasMechanicUpdate ? mechanicName : undefined,
      bayId: hasBayUpdate ? bayId : undefined,
      bayName: hasBayUpdate ? bayName : undefined,
    });
    if (!assignResult.success) {
      return {
        success: false,
        error: assignResult.error || 'Failed to update work order assignment',
      };
    }

    const updatedOrder = assignResult.data;
    const changeParts: string[] = [];
    if (hasMechanicUpdate) {
      changeParts.push(`mechanic ${mechanicName}`);
    }
    if (hasBayUpdate) {
      const targetBayLabel = updatedOrder?.bayName || bayName || (bayId ? 'assigned bay' : 'Unassigned Bay');
      changeParts.push(`service bay ${targetBayLabel}`);
    }

    // Record forensic audit log entry
    await logSecurityEventAction({
      action: `Admin updated work order ${orderNumber}: assigned ${changeParts.join(' and ')}`,
      severity: 'info',
      metadata: {
        workOrderId,
        orderNumber,
        mechanicId: updatedOrder?.mechanicId ?? mechanicId ?? null,
        mechanicName: updatedOrder?.mechanicName ?? mechanicName ?? null,
        bayId: updatedOrder?.bayId ?? bayId ?? null,
        bayName: updatedOrder?.bayName ?? bayName ?? null,
        reason: reason ?? 'Admin workshop dispatch assignment',
      },
    });

    await safeRevalidatePaths();

    // Retrieve updated item
    const refreshed = await fetchAdminRepairsAction();
    const updated: AdminMotorRepairItem =
      refreshed.data?.items.find((item) => item.id === workOrderId || item.orderNumber === orderNumber) ??
      (updatedOrder
        ? mapToAdminMotorRepairItem(updatedOrder)
        : {
            id: workOrderId,
            orderNumber,
            customerName: 'Customer',
            vehicleModel: 'Motorcycle',
            vehicleMake: 'Generic',
            plateNumber: 'N/A',
            serviceCode: 'SRV-01',
            serviceName: 'Repair Service',
            status: 'IN PROGRESS' as const,
            notes: null,
            stageBadge: 'In Progress' as const,
            mechanicId: mechanicId ?? null,
            mechanicName: mechanicName ?? undefined,
            bayId: bayId ?? null,
            bayName: bayName ?? 'Unassigned Bay',
            estimatedDurationMinutes: 30,
            elapsedMinutes: 0,
            remainingMinutes: 30,
            startedAt: null,
            completedAt: null,
            laborTasks: [],
            requiredParts: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });

    return {
      success: true,
      data: updated,
    };
  } catch (error) {
    const sanitized = sanitizeActionError(error, {
      action: 'reassignMotorRepairMechanicAction',
      code: 'REPAIR_REASSIGN_FAILED',
      userMessage: 'Failed to reassign mechanic.',
    });
    return {
      success: false,
      error: sanitized.error,
    };
  }
}
