'use server';

import { z } from 'zod';
import type { WorkOrderStatus } from '@/lib/types/service';
import type { WorkOrderLaborTask } from '@/lib/types/workshop';
import { requireActionSession } from '@/lib/security/api-guard';
import {
  claimWorkOrderSchema,
  updateWorkOrderStatusSchema,
  workOrderLaborTaskSchema,
} from '@/specs/099-mechanic-workshop-queue/contracts/workshop-contracts';
import { workOrderIdSchema } from '@/specs/142-harden-api-routes-server-actions-scanner/contracts/api-hardening';
import {
  fetchWorkshopOrdersAction as _fetchWorkshopOrdersAction,
  updateWorkshopOrderStatusAction as _updateWorkshopOrderStatusAction,
  claimWorkOrderAction as _claimWorkOrderAction,
  assignMechanicAction as _assignMechanicAction,
  fetchOnShiftMechanicsAction as _fetchOnShiftMechanicsAction,
  updateWorkOrderLaborTasksAction as _updateWorkOrderLaborTasksAction,
} from './workshop-actions';

const laborTasksArraySchema = z.array(workOrderLaborTaskSchema).max(100);

export async function fetchWorkshopOrdersAction() {
  const auth = await requireActionSession({ allowedRoles: ['admin', 'staff'] });
  if (!auth.authorized) {
    return { success: false, data: [], error: auth.error };
  }
  return _fetchWorkshopOrdersAction();
}

export async function updateWorkshopOrderStatusAction(
  orderId: string,
  newStatus: WorkOrderStatus,
  notes?: string
) {
  const auth = await requireActionSession({
    allowedRoles: ['admin', 'staff'],
    allowedStaffRoles: ['admin', 'mechanic'],
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const idParsed = workOrderIdSchema.safeParse(orderId);
  const bodyParsed = updateWorkOrderStatusSchema.safeParse({
    status: newStatus,
    notes,
  });
  if (!idParsed.success || !bodyParsed.success) {
    return { success: false, error: 'Invalid work order status update parameters.' };
  }

  return _updateWorkshopOrderStatusAction(
    idParsed.data,
    bodyParsed.data.status,
    bodyParsed.data.notes
  );
}

export async function claimWorkOrderAction(
  orderId: string,
  mechanicId: string,
  mechanicName: string,
  autoStart = false
) {
  const auth = await requireActionSession({
    allowedRoles: ['admin', 'staff'],
    allowedStaffRoles: ['admin', 'mechanic'],
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const parsed = claimWorkOrderSchema.safeParse({
    orderId,
    mechanicId,
    mechanicName,
    autoStart,
  });
  if (!parsed.success) {
    return { success: false, error: 'Invalid claim work order parameters.' };
  }

  return _claimWorkOrderAction(
    parsed.data.orderId,
    parsed.data.mechanicId,
    parsed.data.mechanicName,
    parsed.data.autoStart
  );
}

export async function assignMechanicAction(
  orderId: string,
  mechanicId: string,
  mechanicName: string
) {
  const auth = await requireActionSession({ allowedRoles: ['admin'] });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const parsed = claimWorkOrderSchema.safeParse({
    orderId,
    mechanicId,
    mechanicName,
    autoStart: false,
  });
  if (!parsed.success) {
    return { success: false, error: 'Invalid mechanic assignment parameters.' };
  }

  return _assignMechanicAction(
    parsed.data.orderId,
    parsed.data.mechanicId,
    parsed.data.mechanicName
  );
}

export async function fetchOnShiftMechanicsAction() {
  const auth = await requireActionSession({ allowedRoles: ['admin', 'staff'] });
  if (!auth.authorized) {
    return { success: false, data: [], error: auth.error };
  }
  return _fetchOnShiftMechanicsAction();
}

export async function updateWorkOrderLaborTasksAction(
  orderId: string,
  tasks: WorkOrderLaborTask[]
) {
  const auth = await requireActionSession({
    allowedRoles: ['admin', 'staff'],
    allowedStaffRoles: ['admin', 'mechanic'],
  });
  if (!auth.authorized) {
    return { success: false, error: auth.error };
  }

  const idParsed = workOrderIdSchema.safeParse(orderId);
  const tasksParsed = laborTasksArraySchema.safeParse(tasks);
  if (!idParsed.success || !tasksParsed.success) {
    return { success: false, error: 'Invalid labor task update parameters.' };
  }

  return _updateWorkOrderLaborTasksAction(idParsed.data, tasksParsed.data);
}
