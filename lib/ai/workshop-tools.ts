import { Type } from "@google/genai";
import {
  getRegisteredReadOnlyTools,
  registerReadOnlyTool,
  type ReadOnlyAiTool,
  type ReadOnlyToolContext,
} from "./tools.ts";

/**
 * SIAA-131: Read-Only Labor Services, Service Bays & Work Orders AI Tools
 *
 * All tools execute strictly through `ReadOnlyPrismaClient` (SIAA-133) with:
 * 1. Default `active: true` filter on `labor_services` (inactive services Admin-only).
 * 2. Aggregate bay status counts + linked active work orders on `service_bays`.
 * 3. Safe mechanic projection (`select: { fullName: true }`) on `work_orders`,
 *    never exposing mechanic email, PIN, employeeId, permissions, or auth fields.
 */

const DEFAULT_LABOR_LIMIT = 25;
const MAX_LABOR_LIMIT = 50;
const DEFAULT_WORK_ORDER_LIMIT = 20;
const MAX_WORK_ORDER_LIMIT = 50;
const MAX_BAYS_LIMIT = 50;
const MAX_ACTIVE_WO_PER_BAY = 10;

const COMPLETED_OR_CANCELLED_DB_VALUES = [
  "COMPLETED",
  "CANCELLED",
  "CANCELED",
  "completed",
  "cancelled",
  "canceled",
] as const;

const INACTIVE_WORK_ORDER_STATUS_KEYS = new Set<string>([
  "COMPLETED",
  "CANCELLED",
  "CANCELED",
]);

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

function toOptionalTrimmedString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function toClampedLimit(
  value: unknown,
  defaultLimit: number,
  maxLimit: number
): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return defaultLimit;
  }
  return Math.min(maxLimit, Math.max(1, Math.floor(numeric)));
}

function toNumericAmount(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (value && typeof value === "object") {
    const decimalLike = value as { toNumber?: () => number; toString?: () => string };
    if (typeof decimalLike.toNumber === "function") {
      const converted = decimalLike.toNumber();
      if (Number.isFinite(converted)) {
        return converted;
      }
    }
    if (typeof decimalLike.toString === "function") {
      const parsed = Number(decimalLike.toString());
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toIsoStringOrNull(value: unknown): string | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

export function normalizeWorkshopStatusKey(status: string): string {
  return status
    .trim()
    .toUpperCase()
    .replaceAll(/[\s-]+/g, "_");
}

export function buildWorkOrderStatusVariants(status: string): string[] {
  const normalized = normalizeWorkshopStatusKey(status);
  const variants = new Set<string>([status.trim(), normalized]);

  if (normalized === "IN_PROGRESS") {
    variants.add("IN_PROGRESS");
    variants.add("IN PROGRESS");
  } else if (normalized === "CANCELLED" || normalized === "CANCELED") {
    variants.add("CANCELLED");
    variants.add("CANCELED");
  } else if (normalized.includes("_")) {
    variants.add(normalized.replaceAll("_", " "));
  }

  return Array.from(variants);
}

export function isActiveWorkOrderStatus(status: string): boolean {
  return !INACTIVE_WORK_ORDER_STATUS_KEYS.has(normalizeWorkshopStatusKey(status));
}

function extractSafeMechanicName(mechanic: unknown): string | null {
  if (!mechanic || typeof mechanic !== "object") {
    return null;
  }
  const candidate = (mechanic as { fullName?: unknown }).fullName;
  if (typeof candidate !== "string") {
    return null;
  }
  const trimmed = candidate.trim();
  return trimmed.length > 0 ? trimmed : null;
}

interface RawLaborServiceRow {
  code?: unknown;
  name?: unknown;
  bay?: unknown;
  rate?: unknown;
  duration?: unknown;
  description?: unknown;
  active?: unknown;
}

interface RawWorkOrderRow {
  orderNumber?: unknown;
  plateNumber?: unknown;
  customerName?: unknown;
  vehicleModel?: unknown;
  serviceCode?: unknown;
  serviceName?: unknown;
  status?: unknown;
  estimatedDurationMinutes?: unknown;
  startedAt?: unknown;
  completedAt?: unknown;
  bay?: { name?: unknown; bayType?: unknown } | null;
  mechanic?: { fullName?: unknown } | null;
}

interface RawServiceBayRow {
  name?: unknown;
  bayType?: unknown;
  status?: unknown;
  displayOrder?: unknown;
  workOrders?: RawWorkOrderRow[];
}

function mapLaborServiceRow(row: RawLaborServiceRow): LaborServiceDto {
  return {
    code: typeof row.code === "string" ? row.code : "",
    name: typeof row.name === "string" ? row.name : "",
    bay: typeof row.bay === "string" ? row.bay : "",
    rate: toNumericAmount(row.rate),
    duration: typeof row.duration === "string" ? row.duration : "",
    description: typeof row.description === "string" ? row.description : null,
    active: Boolean(row.active),
  };
}

function mapBayActiveWorkOrderRow(
  row: RawWorkOrderRow
): ServiceBayActiveWorkOrderDto {
  return {
    orderNumber: typeof row.orderNumber === "string" ? row.orderNumber : "",
    plateNumber: typeof row.plateNumber === "string" ? row.plateNumber : "",
    customerName: typeof row.customerName === "string" ? row.customerName : "",
    vehicleModel: typeof row.vehicleModel === "string" ? row.vehicleModel : "",
    serviceCode: typeof row.serviceCode === "string" ? row.serviceCode : "",
    serviceName: typeof row.serviceName === "string" ? row.serviceName : "",
    status: typeof row.status === "string" ? row.status : "",
    estimatedDurationMinutes: toNumericAmount(row.estimatedDurationMinutes),
    startedAt: toIsoStringOrNull(row.startedAt),
    mechanicName: extractSafeMechanicName(row.mechanic),
  };
}

function mapWorkOrderRow(row: RawWorkOrderRow): WorkOrderDto {
  const bayName =
    row.bay && typeof row.bay.name === "string" ? row.bay.name : null;
  const bayType =
    row.bay && typeof row.bay.bayType === "string" ? row.bay.bayType : null;

  return {
    orderNumber: typeof row.orderNumber === "string" ? row.orderNumber : "",
    plateNumber: typeof row.plateNumber === "string" ? row.plateNumber : "",
    customerName: typeof row.customerName === "string" ? row.customerName : "",
    vehicleModel: typeof row.vehicleModel === "string" ? row.vehicleModel : "",
    serviceCode: typeof row.serviceCode === "string" ? row.serviceCode : "",
    serviceName: typeof row.serviceName === "string" ? row.serviceName : "",
    status: typeof row.status === "string" ? row.status : "",
    estimatedDurationMinutes: toNumericAmount(row.estimatedDurationMinutes),
    startedAt: toIsoStringOrNull(row.startedAt),
    completedAt: toIsoStringOrNull(row.completedAt),
    bayName,
    bayType,
    mechanicName: extractSafeMechanicName(row.mechanic),
  };
}

function buildLaborServicesWhere(params: {
  includeInactiveApplied: boolean;
  code?: string;
  bay?: string;
  query?: string;
}): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (!params.includeInactiveApplied) {
    where.active = true;
  }

  const andFilters: Record<string, unknown>[] = [];
  if (params.code) {
    andFilters.push({ code: { contains: params.code, mode: "insensitive" } });
  }
  if (params.bay) {
    andFilters.push({ bay: { contains: params.bay, mode: "insensitive" } });
  }
  if (params.query) {
    andFilters.push({
      OR: [
        { code: { contains: params.query, mode: "insensitive" } },
        { name: { contains: params.query, mode: "insensitive" } },
        { bay: { contains: params.query, mode: "insensitive" } },
        { description: { contains: params.query, mode: "insensitive" } },
      ],
    });
  }
  if (andFilters.length > 0) {
    where.AND = andFilters;
  }

  return where;
}

function formatLaborServicesNotFoundMessage(
  includeInactiveApplied: boolean,
  searchLabel?: string
): string {
  const scopePrefix = includeInactiveApplied ? "" : "active ";
  if (searchLabel) {
    return `No ${scopePrefix}labor services matching "${searchLabel}" were found in SWIFT.`;
  }
  return `No ${scopePrefix}labor services were found in SWIFT.`;
}

export async function executeLookupLaborServices(
  args: LookupLaborServicesArgs,
  context: ReadOnlyToolContext
): Promise<LookupLaborServicesResult> {
  const includeInactiveApplied =
    context.roleScope === "admin" && args.includeInactive === true;

  if (!context.prisma?.laborService?.findMany) {
    return {
      found: false,
      count: 0,
      includeInactiveApplied,
      services: [],
      message:
        "SWIFT labor services lookup is currently unavailable because the database client is not connected.",
    };
  }

  const query = toOptionalTrimmedString(args.query);
  const code = toOptionalTrimmedString(args.code);
  const bay = toOptionalTrimmedString(args.bay);
  const limit = toClampedLimit(args.limit, DEFAULT_LABOR_LIMIT, MAX_LABOR_LIMIT);
  const where = buildLaborServicesWhere({
    includeInactiveApplied,
    code,
    bay,
    query,
  });

  const rawRows = (await context.prisma.laborService.findMany({
    where,
    select: {
      code: true,
      name: true,
      bay: true,
      rate: true,
      duration: true,
      description: true,
      active: true,
    },
    orderBy: [{ active: "desc" }, { code: "asc" }],
    take: limit,
  })) as RawLaborServiceRow[];

  const mapped = Array.isArray(rawRows)
    ? rawRows
        .map(mapLaborServiceRow)
        .filter((svc) => includeInactiveApplied || svc.active)
    : [];

  if (mapped.length === 0) {
    return {
      found: false,
      count: 0,
      includeInactiveApplied,
      services: [],
      message: formatLaborServicesNotFoundMessage(
        includeInactiveApplied,
        code ?? query ?? bay
      ),
    };
  }

  const scopePrefix = includeInactiveApplied ? "" : "active ";
  const suffix = mapped.length === 1 ? "" : "s";
  return {
    found: true,
    count: mapped.length,
    includeInactiveApplied,
    services: mapped,
    message: `Found ${mapped.length} ${scopePrefix}labor service${suffix} in SWIFT.`,
  };
}

export async function executeGetServiceBayAvailability(
  args: GetServiceBayAvailabilityArgs,
  context: ReadOnlyToolContext
): Promise<GetServiceBayAvailabilityResult> {
  const emptySummary: ServiceBayStatusSummary = {
    totalBays: 0,
    availableCount: 0,
    occupiedCount: 0,
    queuedCount: 0,
    otherCount: 0,
    statusCounts: {},
  };

  if (!context.prisma?.serviceBay?.findMany) {
    return {
      found: false,
      count: 0,
      summary: emptySummary,
      bays: [],
      message:
        "SWIFT service bay availability lookup is currently unavailable because the database client is not connected.",
    };
  }

  const statusFilter = toOptionalTrimmedString(args.status);
  const query = toOptionalTrimmedString(args.query)?.toLowerCase();
  const includeWorkOrders = args.includeWorkOrders !== false;

  const select: Record<string, unknown> = {
    name: true,
    bayType: true,
    status: true,
    displayOrder: true,
  };

  if (includeWorkOrders) {
    select.workOrders = {
      where: {
        status: {
          notIn: [...COMPLETED_OR_CANCELLED_DB_VALUES],
        },
      },
      select: {
        orderNumber: true,
        plateNumber: true,
        customerName: true,
        vehicleModel: true,
        serviceCode: true,
        serviceName: true,
        status: true,
        estimatedDurationMinutes: true,
        startedAt: true,
        mechanic: {
          select: {
            fullName: true,
          },
        },
      },
      orderBy: [{ startedAt: "asc" }, { createdAt: "asc" }],
      take: MAX_ACTIVE_WO_PER_BAY,
    };
  }

  const rawBays = (await context.prisma.serviceBay.findMany({
    select,
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    take: MAX_BAYS_LIMIT,
  })) as RawServiceBayRow[];

  const allBays: ServiceBayDto[] = Array.isArray(rawBays)
    ? rawBays.map((row) => {
        const rawOrders = Array.isArray(row.workOrders) ? row.workOrders : [];
        const activeOrders = rawOrders
          .map(mapBayActiveWorkOrderRow)
          .filter((wo) => isActiveWorkOrderStatus(wo.status));

        return {
          name: typeof row.name === "string" ? row.name : "",
          bayType: typeof row.bayType === "string" ? row.bayType : "",
          status: typeof row.status === "string" ? row.status : "UNKNOWN",
          displayOrder: toNumericAmount(row.displayOrder),
          activeWorkOrderCount: activeOrders.length,
          activeWorkOrders: activeOrders,
        };
      })
    : [];

  const statusCounts: Record<string, number> = {};
  let availableCount = 0;
  let occupiedCount = 0;
  let queuedCount = 0;
  let otherCount = 0;

  for (const bay of allBays) {
    const normalized = normalizeWorkshopStatusKey(bay.status);
    statusCounts[normalized] = (statusCounts[normalized] ?? 0) + 1;
    if (normalized === "AVAILABLE") {
      availableCount += 1;
    } else if (normalized === "OCCUPIED") {
      occupiedCount += 1;
    } else if (normalized === "QUEUED") {
      queuedCount += 1;
    } else {
      otherCount += 1;
    }
  }

  const summary: ServiceBayStatusSummary = {
    totalBays: allBays.length,
    availableCount,
    occupiedCount,
    queuedCount,
    otherCount,
    statusCounts,
  };

  const normalizedFilter = statusFilter
    ? normalizeWorkshopStatusKey(statusFilter)
    : undefined;

  const filteredBays = allBays.filter((bay) => {
    if (
      normalizedFilter &&
      normalizeWorkshopStatusKey(bay.status) !== normalizedFilter
    ) {
      return false;
    }
    if (query) {
      const haystack = `${bay.name} ${bay.bayType}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  if (filteredBays.length === 0) {
    return {
      found: false,
      count: 0,
      summary,
      bays: [],
      message: statusFilter
        ? `No service bays with status "${statusFilter}" were found in SWIFT. Current totals: ${availableCount} available, ${occupiedCount} occupied, ${queuedCount} queued out of ${allBays.length} bays.`
        : "No matching service bays were found in SWIFT.",
    };
  }

  return {
    found: true,
    count: filteredBays.length,
    summary,
    bays: filteredBays,
    message: `Returned ${filteredBays.length} of ${allBays.length} service bays (${availableCount} AVAILABLE, ${occupiedCount} OCCUPIED, ${queuedCount} QUEUED).`,
  };
}

interface NormalizedWorkOrderFilters {
  orderNumber?: string;
  plateNumber?: string;
  customerName?: string;
  status?: string;
  serviceCode?: string;
  bayName?: string;
  query?: string;
  activeOnly: boolean;
}

function buildWorkOrdersWhere(
  filters: NormalizedWorkOrderFilters
): Record<string, unknown> {
  const andFilters: Record<string, unknown>[] = [];
  if (filters.orderNumber) {
    andFilters.push({
      orderNumber: { contains: filters.orderNumber, mode: "insensitive" },
    });
  }
  if (filters.plateNumber) {
    andFilters.push({
      plateNumber: { contains: filters.plateNumber, mode: "insensitive" },
    });
  }
  if (filters.customerName) {
    andFilters.push({
      customerName: { contains: filters.customerName, mode: "insensitive" },
    });
  }
  if (filters.serviceCode) {
    andFilters.push({
      serviceCode: { contains: filters.serviceCode, mode: "insensitive" },
    });
  }
  if (filters.bayName) {
    andFilters.push({
      bay: { name: { contains: filters.bayName, mode: "insensitive" } },
    });
  }
  if (filters.status) {
    const variants = buildWorkOrderStatusVariants(filters.status);
    andFilters.push({
      OR: variants.map((variant) => ({
        status: { equals: variant, mode: "insensitive" },
      })),
    });
  } else if (filters.activeOnly) {
    andFilters.push({
      status: {
        notIn: [...COMPLETED_OR_CANCELLED_DB_VALUES],
      },
    });
  }

  if (filters.query) {
    andFilters.push({
      OR: [
        { orderNumber: { contains: filters.query, mode: "insensitive" } },
        { plateNumber: { contains: filters.query, mode: "insensitive" } },
        { customerName: { contains: filters.query, mode: "insensitive" } },
        { serviceCode: { contains: filters.query, mode: "insensitive" } },
        { serviceName: { contains: filters.query, mode: "insensitive" } },
        { vehicleModel: { contains: filters.query, mode: "insensitive" } },
        { bay: { name: { contains: filters.query, mode: "insensitive" } } },
      ],
    });
  }

  return andFilters.length > 0 ? { AND: andFilters } : {};
}

function formatWorkOrdersNotFoundMessage(
  filters: NormalizedWorkOrderFilters
): string {
  if (filters.orderNumber) {
    return `Work order ${filters.orderNumber} was not found in SWIFT.`;
  }
  if (filters.plateNumber) {
    return `No work order for plate ${filters.plateNumber} was found in SWIFT.`;
  }
  const target =
    filters.query ??
    filters.customerName ??
    filters.serviceCode ??
    filters.bayName ??
    filters.status;
  if (target) {
    return `No work orders matching "${target}" were found in SWIFT.`;
  }
  if (filters.activeOnly) {
    return "There are currently no active work orders in SWIFT.";
  }
  return "No work orders were found in SWIFT.";
}

export async function executeLookupWorkOrders(
  args: LookupWorkOrdersArgs,
  context: ReadOnlyToolContext
): Promise<LookupWorkOrdersResult> {
  if (!context.prisma?.workOrder?.findMany) {
    return {
      found: false,
      count: 0,
      workOrders: [],
      message:
        "SWIFT work order lookup is currently unavailable because the database client is not connected.",
    };
  }

  const filters: NormalizedWorkOrderFilters = {
    orderNumber: toOptionalTrimmedString(args.orderNumber),
    plateNumber: toOptionalTrimmedString(args.plateNumber),
    customerName: toOptionalTrimmedString(args.customerName),
    status: toOptionalTrimmedString(args.status),
    serviceCode: toOptionalTrimmedString(args.serviceCode),
    bayName: toOptionalTrimmedString(args.bayName),
    query: toOptionalTrimmedString(args.query),
    activeOnly: args.activeOnly === true,
  };
  const limit = toClampedLimit(
    args.limit,
    DEFAULT_WORK_ORDER_LIMIT,
    MAX_WORK_ORDER_LIMIT
  );
  const where = buildWorkOrdersWhere(filters);

  const rawOrders = (await context.prisma.workOrder.findMany({
    where,
    select: {
      orderNumber: true,
      plateNumber: true,
      customerName: true,
      vehicleModel: true,
      serviceCode: true,
      serviceName: true,
      status: true,
      estimatedDurationMinutes: true,
      startedAt: true,
      completedAt: true,
      bay: {
        select: {
          name: true,
          bayType: true,
        },
      },
      mechanic: {
        select: {
          fullName: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }],
    take: limit,
  })) as RawWorkOrderRow[];

  const mapped = Array.isArray(rawOrders) ? rawOrders.map(mapWorkOrderRow) : [];

  if (mapped.length === 0) {
    return {
      found: false,
      count: 0,
      workOrders: [],
      message: formatWorkOrdersNotFoundMessage(filters),
    };
  }

  const suffix = mapped.length === 1 ? "" : "s";
  return {
    found: true,
    count: mapped.length,
    workOrders: mapped,
    message: `Found ${mapped.length} work order${suffix} in SWIFT.`,
  };
}

export const lookupLaborServicesTool: ReadOnlyAiTool<
  LookupLaborServicesArgs,
  LookupLaborServicesResult
> = {
  name: "lookup_labor_services",
  description:
    "Read-only lookup of SWIFT workshop labor services including code, name, bay, flat-rate fee (PHP), duration, description, and active flag. Defaults to active services only; only Admin may request inactive services.",
  accessMode: "read-only",
  allowedRoles: ["admin", "cashier"],
  declaration: {
    name: "lookup_labor_services",
    description:
      "Search or list SWIFT workshop labor services (code, name, assigned bay, rate in PHP, duration, description). Defaults to active services only unless an Admin explicitly asks for inactive/archived services.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            "Optional keyword to match against service code, name, bay, or description (e.g. 'tune-up', 'oil change', 'CVT').",
        },
        code: {
          type: Type.STRING,
          description:
            "Optional exact or partial service code (e.g. 'SVC-TUNE', 'SRV-OIL-01').",
        },
        bay: {
          type: Type.STRING,
          description: "Optional service bay name filter (e.g. 'Bay 1').",
        },
        includeInactive: {
          type: Type.BOOLEAN,
          description:
            "Set true ONLY when an Admin explicitly asks to include inactive or archived labor services. Defaults to false.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum number of labor services to return (default 25, max 50).",
        },
      },
    },
  },
  execute: executeLookupLaborServices,
};

export const getServiceBayAvailabilityTool: ReadOnlyAiTool<
  GetServiceBayAvailabilityArgs,
  GetServiceBayAvailabilityResult
> = {
  name: "get_service_bay_availability",
  description:
    "Read-only lookup of real-time SWIFT service bay availability, bay types, status counts (AVAILABLE, OCCUPIED, QUEUED), and currently linked active work orders.",
  accessMode: "read-only",
  allowedRoles: ["admin", "cashier"],
  declaration: {
    name: "get_service_bay_availability",
    description:
      "Retrieve SWIFT service bays ordered by displayOrder with real-time status (AVAILABLE, OCCUPIED, QUEUED), bayType, aggregate status counts across all bays, and linked active work order counts/details.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          description:
            "Optional status filter such as 'AVAILABLE', 'OCCUPIED', or 'QUEUED'. Aggregate counts for all bays are still included in summary.",
        },
        query: {
          type: Type.STRING,
          description:
            "Optional keyword matching bay name or bay type (e.g. 'Bay 2', 'Express', 'Scooter').",
        },
        includeWorkOrders: {
          type: Type.BOOLEAN,
          description:
            "Whether to include currently linked active work order details for each bay (defaults to true).",
        },
      },
    },
  },
  execute: executeGetServiceBayAvailability,
};

export const lookupWorkOrdersTool: ReadOnlyAiTool<
  LookupWorkOrdersArgs,
  LookupWorkOrdersResult
> = {
  name: "lookup_work_orders",
  description:
    "Read-only lookup of SWIFT repair work orders by order number, plate number, customer name, status, service code, bay name, or keyword. Returns bay name and mechanic display name only.",
  accessMode: "read-only",
  allowedRoles: ["admin", "cashier"],
  declaration: {
    name: "lookup_work_orders",
    description:
      "Look up SWIFT workshop repair work orders by orderNumber (e.g. 'WO-2026-004'), plateNumber (e.g. 'ABC-1234'), customerName, status (QUEUED, IN_PROGRESS, COMPLETED), serviceCode, bayName, or general query.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderNumber: {
          type: Type.STRING,
          description: "Work order number (e.g. 'WO-2026-004' or 'WO-2026-0001').",
        },
        plateNumber: {
          type: Type.STRING,
          description: "Motorcycle plate number (e.g. 'ABC-1234' or 'ND-10492').",
        },
        customerName: {
          type: Type.STRING,
          description: "Customer name to search.",
        },
        status: {
          type: Type.STRING,
          description:
            "Optional work order status filter (e.g. 'QUEUED', 'IN_PROGRESS', 'COMPLETED').",
        },
        serviceCode: {
          type: Type.STRING,
          description: "Optional labor service code (e.g. 'SRV-OIL-01').",
        },
        bayName: {
          type: Type.STRING,
          description: "Optional service bay name filter (e.g. 'Bay 2').",
        },
        query: {
          type: Type.STRING,
          description:
            "General search term matching order number, plate number, customer, vehicle model, service, or bay.",
        },
        activeOnly: {
          type: Type.BOOLEAN,
          description:
            "If true and status is omitted, returns only active (non-completed, non-cancelled) work orders.",
        },
        limit: {
          type: Type.INTEGER,
          description: "Maximum number of work orders to return (default 20, max 50).",
        },
      },
    },
  },
  execute: executeLookupWorkOrders,
};

export const WORKSHOP_READ_ONLY_TOOLS = [
  lookupLaborServicesTool,
  getServiceBayAvailabilityTool,
  lookupWorkOrdersTool,
] as const;

/**
 * Registers all SIAA-131 read-only workshop tools in the centralized tool registry.
 */
export function registerWorkshopReadOnlyTools(): void {
  registerReadOnlyTool(lookupLaborServicesTool);
  registerReadOnlyTool(getServiceBayAvailabilityTool);
  registerReadOnlyTool(lookupWorkOrdersTool);
}

/**
 * Idempotently ensures the SIAA-131 workshop tools are registered before
 * Gemini tool declarations are collected.
 */
export function ensureWorkshopReadOnlyToolsRegistered(): void {
  const existingNames = new Set(
    getRegisteredReadOnlyTools().map((tool) => tool.name)
  );
  if (!existingNames.has(lookupLaborServicesTool.name)) {
    registerReadOnlyTool(lookupLaborServicesTool);
  }
  if (!existingNames.has(getServiceBayAvailabilityTool.name)) {
    registerReadOnlyTool(getServiceBayAvailabilityTool);
  }
  if (!existingNames.has(lookupWorkOrdersTool.name)) {
    registerReadOnlyTool(lookupWorkOrdersTool);
  }
}

registerWorkshopReadOnlyTools();
