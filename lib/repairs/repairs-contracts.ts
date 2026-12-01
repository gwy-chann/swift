import { z } from 'zod';
import type { WorkOrderStatus } from '../types/service.ts';
import type { DetailedWorkOrder } from '../types/workshop.ts';

export type RepairStageBadge =
  | 'Pending'
  | 'In Progress'
  | 'Waiting for Parts'
  | 'Ready for Release';

export interface AdminMotorRepairItem extends DetailedWorkOrder {
  vehicleMake: string;
  stageBadge: RepairStageBadge;
  elapsedMinutes: number;
}

export interface RepairsDashboardKpiSummary {
  activeRepairsCount: number;
  inProgressCount: number;
  waitingForPartsCount: number;
  completedTodayCount: number;
  occupiedBays: number;
  totalBays: number;
  bayUtilizationPercent: number;
}

export interface RepairsFilterState {
  searchQuery: string;
  statusFilter: 'ALL' | WorkOrderStatus;
  mechanicFilter: 'ALL' | (string & {});
  bayFilter: 'ALL' | (string & {});
  viewMode: 'grid' | 'table';
}

export interface RepairsActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export const AdminReassignMechanicSchema = z
  .object({
    workOrderId: z.string().min(1, 'Work order ID is required'),
    orderNumber: z.string().min(1, 'Order number is required'),
    mechanicId: z.string().optional().nullable(),
    mechanicName: z.string().optional().nullable(),
    bayId: z.string().optional().nullable(),
    bayName: z.string().optional().nullable(),
    reason: z.string().optional(),
  })
  .refine(
    (data) =>
      (Boolean(data.mechanicId?.trim()) && Boolean(data.mechanicName?.trim())) ||
      data.bayId !== undefined,
    {
      message: 'Either a mechanic or a service bay must be specified for assignment',
    }
  );

export type AdminReassignMechanicInput = z.infer<typeof AdminReassignMechanicSchema>;

export const RepairsFilterSchema = z.object({
  searchQuery: z.string().default(''),
  statusFilter: z.enum(['ALL', 'QUEUED', 'IN PROGRESS', 'PENDING_PARTS', 'COMPLETED', 'CANCELLED']).default('ALL'),
  mechanicFilter: z.string().default('ALL'),
  bayFilter: z.string().default('ALL'),
  viewMode: z.enum(['grid', 'table']).default('grid'),
});
