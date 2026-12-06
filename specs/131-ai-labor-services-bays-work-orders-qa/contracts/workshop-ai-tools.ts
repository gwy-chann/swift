/**
 * SIAA-131 Contracts: Read-Only Labor Services, Service Bays & Work Orders AI Tools
 */

export interface LookupLaborServicesArgs extends Record<string, unknown> {
  query?: string;
  code?: string;
  bay?: string;
  includeInactive?: boolean;
  limit?: number;
}

export interface LaborServiceDto {
  code: string;
  name: string;
  bay: string;
  rate: number;
  duration: string;
  description: string | null;
  active: boolean;
}

export interface LookupLaborServicesResult {
  found: boolean;
  count: number;
  includeInactiveApplied: boolean;
  services: LaborServiceDto[];
  message: string;
}

export interface GetServiceBayAvailabilityArgs extends Record<string, unknown> {
  status?: string;
  query?: string;
  includeWorkOrders?: boolean;
}

export interface ServiceBayActiveWorkOrderDto {
  orderNumber: string;
  plateNumber: string;
  customerName: string;
  vehicleModel: string;
  serviceCode: string;
  serviceName: string;
  status: string;
  estimatedDurationMinutes: number;
  startedAt: string | null;
  mechanicName: string | null;
}

export interface ServiceBayDto {
  name: string;
  bayType: string;
  status: string;
  displayOrder: number;
  activeWorkOrderCount: number;
  activeWorkOrders: ServiceBayActiveWorkOrderDto[];
}

export interface ServiceBayStatusSummary {
  totalBays: number;
  availableCount: number;
  occupiedCount: number;
  queuedCount: number;
  otherCount: number;
  statusCounts: Record<string, number>;
}

export interface GetServiceBayAvailabilityResult {
  found: boolean;
  count: number;
  summary: ServiceBayStatusSummary;
  bays: ServiceBayDto[];
  message: string;
}

export interface LookupWorkOrdersArgs extends Record<string, unknown> {
  orderNumber?: string;
  plateNumber?: string;
  customerName?: string;
  status?: string;
  serviceCode?: string;
  bayName?: string;
  query?: string;
  activeOnly?: boolean;
  limit?: number;
}

export interface WorkOrderDto {
  orderNumber: string;
  plateNumber: string;
  customerName: string;
  vehicleModel: string;
  serviceCode: string;
  serviceName: string;
  status: string;
  estimatedDurationMinutes: number;
  startedAt: string | null;
  completedAt: string | null;
  bayName: string | null;
  bayType: string | null;
  mechanicName: string | null;
}

export interface LookupWorkOrdersResult {
  found: boolean;
  count: number;
  workOrders: WorkOrderDto[];
  message: string;
}
