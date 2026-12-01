import type { WorkOrderLaborTask } from '@/lib/types/workshop';

/**
 * Standard server action result envelope for workshop actions.
 */
export interface WorkshopActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Payload parameters for updating work order labor checklist tasks.
 */
export interface UpdateWorkOrderLaborTasksParams {
  orderId: string;
  tasks: WorkOrderLaborTask[];
}

/**
 * Successful response data returned when labor tasks are persisted.
 */
export interface UpdateWorkOrderLaborTasksResultData {
  orderId: string;
  laborTasks: WorkOrderLaborTask[];
  updatedAt: string;
}

/**
 * Realtime broadcast payload type for WORK_ORDER_LABOR_TASKS_UPDATED.
 */
export interface WorkOrderLaborTasksUpdatedBroadcastPayload {
  orderId: string;
  orderNumber?: string;
  laborTasks: WorkOrderLaborTask[];
  updatedAt: string;
}

/**
 * Canonical default diagnostic and labor checklist items.
 * Note: `completed` defaults strictly to `false` (no fake status derivation).
 */
export const DEFAULT_WORKSHOP_LABOR_TASKS: readonly WorkOrderLaborTask[] = [
  { id: '1', description: 'Initial diagnostic & safety check', completed: false },
  { id: '2', description: 'Execute scheduled repair service', completed: false },
  { id: '3', description: 'Post-service road test & inspection', completed: false },
] as const;

/**
 * Creates a clean copy of default labor tasks.
 */
export function createDefaultLaborTasks(): WorkOrderLaborTask[] {
  return DEFAULT_WORKSHOP_LABOR_TASKS.map((t) => ({ ...t }));
}

/**
 * Validates labor tasks structure before persistence.
 */
export function validateLaborTasks(tasks: unknown): { valid: boolean; error?: string } {
  if (!Array.isArray(tasks)) {
    return { valid: false, error: 'Labor tasks must be an array' };
  }

  for (let i = 0; i < tasks.length; i++) {
    const item = tasks[i];
    if (!item || typeof item !== 'object') {
      return { valid: false, error: `Invalid labor task item at index ${i}` };
    }
    if (typeof (item as Record<string, unknown>).id !== 'string' || !(item as Record<string, unknown>).id) {
      return { valid: false, error: `Labor task at index ${i} is missing a valid id` };
    }
    if (typeof (item as Record<string, unknown>).description !== 'string' || !(item as Record<string, unknown>).description) {
      return { valid: false, error: `Labor task at index ${i} is missing a description` };
    }
    if (typeof (item as Record<string, unknown>).completed !== 'boolean') {
      return { valid: false, error: `Labor task at index ${i} has non-boolean completed state` };
    }
  }

  return { valid: true };
}
