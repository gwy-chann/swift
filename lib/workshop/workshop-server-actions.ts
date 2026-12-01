'use server';

import type { WorkOrderStatus } from '@/lib/types/service';
import type { WorkOrderLaborTask } from '@/lib/types/workshop';
import {
  fetchWorkshopOrdersAction as _fetchWorkshopOrdersAction,
  updateWorkshopOrderStatusAction as _updateWorkshopOrderStatusAction,
  claimWorkOrderAction as _claimWorkOrderAction,
  assignMechanicAction as _assignMechanicAction,
  fetchOnShiftMechanicsAction as _fetchOnShiftMechanicsAction,
  updateWorkOrderLaborTasksAction as _updateWorkOrderLaborTasksAction,
} from './workshop-actions';

export async function fetchWorkshopOrdersAction() {
  return _fetchWorkshopOrdersAction();
}

export async function updateWorkshopOrderStatusAction(
  orderId: string,
  newStatus: WorkOrderStatus,
  notes?: string
) {
  return _updateWorkshopOrderStatusAction(orderId, newStatus, notes);
}

export async function claimWorkOrderAction(
  orderId: string,
  mechanicId: string,
  mechanicName: string,
  autoStart = false
) {
  return _claimWorkOrderAction(orderId, mechanicId, mechanicName, autoStart);
}

export async function assignMechanicAction(
  orderId: string,
  mechanicId: string,
  mechanicName: string
) {
  return _assignMechanicAction(orderId, mechanicId, mechanicName);
}

export async function fetchOnShiftMechanicsAction() {
  return _fetchOnShiftMechanicsAction();
}

export async function updateWorkOrderLaborTasksAction(
  orderId: string,
  tasks: WorkOrderLaborTask[]
) {
  return _updateWorkOrderLaborTasksAction(orderId, tasks);
}
