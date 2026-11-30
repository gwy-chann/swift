import type { WorkOrderStatus } from '@/lib/types/service';
import type { DetailedWorkOrder } from '@/lib/types/workshop';
import type { AdminMotorRepairItem } from '@/lib/repairs/repairs-contracts';

/**
 * Standard server action result envelope for workshop actions.
 */
export interface WorkshopActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Payload parameters for claiming an unassigned work order.
 */
export interface ClaimWorkOrderParams {
  orderId: string;
  mechanicId: string;
  mechanicName: string;
  autoStart?: boolean; // Defaults to false
}

/**
 * Canonical error string when starting an unassigned work order is attempted.
 */
export const UNASSIGNED_JOB_START_ERROR =
  'Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting';

/**
 * Validates whether a work order meets the precondition to transition to IN PROGRESS.
 */
export function canStartWorkOrder(order: {
  status: WorkOrderStatus;
  mechanicId?: string | null;
}): { allowed: boolean; reason?: string } {
  if (order.status !== 'QUEUED') {
    return {
      allowed: false,
      reason: `Work order in status ${order.status} cannot be started`,
    };
  }

  if (!order.mechanicId || order.mechanicId.trim() === '') {
    return {
      allowed: false,
      reason: UNASSIGNED_JOB_START_ERROR,
    };
  }

  return { allowed: true };
}

/**
 * Realtime broadcast payload types for the operational-intelligence channel.
 */
export interface WorkOrderAssignedBroadcastEvent {
  id: string;
  order_number: string;
  mechanic_id: string;
  mechanic_name: string;
  status: 'QUEUED';
  updated_at: string;
}

export interface WorkOrderStatusChangedBroadcastEvent {
  id: string;
  status: WorkOrderStatus;
  updated_at: string;
}

export type OperationalIntelligenceEvent =
  | { type: 'WORK_ORDER_ASSIGNED'; payload: WorkOrderAssignedBroadcastEvent }
  | { type: 'WORK_ORDER_UPDATED'; payload: WorkOrderStatusChangedBroadcastEvent };
