import type { WorkOrderStatus } from '../types/service.ts';
import type { DetailedWorkOrder, WorkOrderLaborTask } from '../types/workshop.ts';
import {
  DANTE_REYES_PROFILE_ID,
  MOCK_SERVICE_BAYS,
} from './workshop-mock-data.ts';
import { normalizeProfileId } from '../staff/constants.ts';
import {
  validateWorkOrderStatusTransition,
  calculateRemainingMinutes,
} from '../services/service-bay-mapper.ts';
import {
  matchServiceBay,
  resolveCanonicalServiceBay,
  type BayOption,
  type LaborServiceBayLookup,
} from './bay-resolver.ts';
import { MOCK_SERVICES } from '../mock-data/services.ts';

async function safeRevalidatePaths() {
  try {
    const { revalidatePath } = await import('next/cache');
    revalidatePath('/staff/work-orders');
    revalidatePath('/admin');
    revalidatePath('/admin/repairs');
  } catch {
    // Revalidation not active in pure Node.js test runner
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// In-memory cache for demo and offline test resilient mode
let inMemoryOrders: DetailedWorkOrder[] = [];

export function appendInMemoryWorkOrder(order: DetailedWorkOrder): void {
  inMemoryOrders = [
    order,
    ...inMemoryOrders.filter((o) => o.id !== order.id && o.orderNumber !== order.orderNumber),
  ];
}

export function getInMemoryWorkOrders(): DetailedWorkOrder[] {
  return [...inMemoryOrders];
}

export function resetInMemoryWorkOrders(initialOrders: DetailedWorkOrder[] = []): void {
  inMemoryOrders = [...initialOrders];
}

export interface WorkshopActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

interface DbWorkOrderRow {
  id: string;
  order_number: string;
  bay_id?: string | null;
  service_bays?: { name?: string | null } | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  vehicle_model?: string | null;
  plate_number?: string | null;
  service_code?: string | null;
  service_name?: string | null;
  mechanic_id?: string | null;
  profiles?: { id?: string; full_name?: string | null; name?: string | null } | null;
  status?: string | null;
  estimated_duration_minutes?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
  notes?: string | null;
  labor_tasks?: WorkOrderLaborTask[] | null;
  created_at?: string | null;
  updated_at?: string | null;
}

function mapDbRowToDetailedWorkOrder(
  row: DbWorkOrderRow,
  fallbackMechanicName?: string,
  now?: string
): DetailedWorkOrder {
  const mockMatch = inMemoryOrders.find((m) => m.orderNumber === row.order_number || m.id === row.id);
  const mechanicName =
    row.profiles?.full_name ??
    row.profiles?.name ??
    (row.mechanic_id === DANTE_REYES_PROFILE_ID ? 'Dante Reyes' : (fallbackMechanicName ?? mockMatch?.mechanicName));

  const status = (row.status || 'QUEUED') as WorkOrderStatus;
  const duration = row.estimated_duration_minutes ?? 30;

  const rawLaborTasks =
    row.labor_tasks && Array.isArray(row.labor_tasks) && row.labor_tasks.length > 0
      ? row.labor_tasks
      : mockMatch?.laborTasks;

  const defaultTasks: WorkOrderLaborTask[] = [
    { id: '1', description: 'Initial diagnostic & safety check', completed: false },
    { id: '2', description: 'Execute scheduled repair service', completed: false },
    { id: '3', description: 'Post-service road test & inspection', completed: false },
  ];

  return {
    id: row.id,
    orderNumber: row.order_number,
    bayId: row.bay_id ?? null,
    bayName: row.service_bays?.name ?? mockMatch?.bayName ?? 'Unassigned Bay',
    customerName: row.customer_name || 'Walk-in Customer',
    customerPhone: row.customer_phone ?? mockMatch?.customerPhone ?? '0917-000-0000',
    vehicleModel: row.vehicle_model || 'Motorcycle',
    plateNumber: row.plate_number || 'N/A',
    serviceCode: row.service_code || 'SRV-01',
    serviceName: row.service_name || 'Repair Service',
    mechanicId: row.mechanic_id ?? null,
    mechanicName,
    status,
    estimatedDurationMinutes: duration,
    remainingMinutes: calculateRemainingMinutes(row.started_at, duration),
    startedAt: row.started_at ?? null,
    completedAt: row.completed_at ?? null,
    notes: row.notes ?? mockMatch?.notes ?? null,
    laborTasks: rawLaborTasks ?? defaultTasks,
    requiredParts: mockMatch?.requiredParts ?? [],
    createdAt: row.created_at ?? (now || new Date().toISOString()),
    updatedAt: row.updated_at ?? (now || new Date().toISOString()),
  };
}

async function loadBayLookupData(
  supabase: ReturnType<typeof import('../supabase/server.ts').createAdminClient>
): Promise<{ serviceBays: BayOption[]; laborServices: LaborServiceBayLookup[] }> {
  const [baysRes, servicesRes] = await Promise.all([
    supabase.from('service_bays').select('id, name').order('display_order', { ascending: true }),
    supabase.from('labor_services').select('code, name, bay'),
  ]);
  const serviceBays =
    !baysRes.error && baysRes.data && baysRes.data.length > 0
      ? baysRes.data.map((b) => ({ id: b.id, name: b.name }))
      : MOCK_SERVICE_BAYS.map((b) => ({ id: b.id, name: b.name }));
  const laborServices =
    !servicesRes.error && servicesRes.data && servicesRes.data.length > 0
      ? servicesRes.data.map((s) => ({ code: s.code, name: s.name, bay: s.bay }))
      : MOCK_SERVICES;
  return { serviceBays, laborServices };
}

async function mapAndBackfillDbOrders(
  supabase: ReturnType<typeof import('../supabase/server.ts').createAdminClient>,
  rows: DbWorkOrderRow[]
): Promise<DetailedWorkOrder[]> {
  const hasUnassignedBay = rows.some((r) => !r.bay_id);
  const { serviceBays, laborServices } = hasUnassignedBay
    ? await loadBayLookupData(supabase)
    : { serviceBays: [], laborServices: [] };

  const backfillTasks: Promise<unknown>[] = [];
  const mapped = rows.map((row) => {
    const order = mapDbRowToDetailedWorkOrder(row);
    if (!order.bayId && hasUnassignedBay) {
      const resolved = resolveCanonicalServiceBay({
        explicitBay: order.bayName !== 'Unassigned Bay' ? order.bayName : null,
        serviceCode: order.serviceCode,
        serviceName: order.serviceName,
        serviceBays,
        laborServices,
      });
      if (resolved.bayId) {
        order.bayId = resolved.bayId;
        order.bayName = resolved.bayName;
        backfillTasks.push(
          Promise.resolve(
            supabase.from('work_orders').update({ bay_id: resolved.bayId }).eq('id', row.id)
          ).catch((backfillErr) => {
            console.warn('[Workshop Action] Bay backfill warning:', backfillErr);
          })
        );
      } else if (resolved.bayName !== 'Unassigned Bay') {
        order.bayName = resolved.bayName;
      }
    }
    return order;
  });

  if (backfillTasks.length > 0) {
    await Promise.allSettled(backfillTasks);
  }
  return mapped;
}

/**
 * Retrieves all active, queued, and completed work orders for workshop floor view.
 */
export async function fetchWorkshopOrdersAction(): Promise<WorkshopActionResult<DetailedWorkOrder[]>> {
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      try {
        const { createAdminClient } = await import('../supabase/server.ts');
        const supabase = createAdminClient();

        const { data: dbOrders, error } = await supabase
          .from('work_orders')
          .select(`
            *,
            service_bays (
              name
            ),
            profiles:mechanic_id (
              id,
              full_name
            )
          `)
          .order('created_at', { ascending: false });

        if (!error && dbOrders) {
          const rows = dbOrders as unknown as DbWorkOrderRow[];
          const mapped = await mapAndBackfillDbOrders(supabase, rows);

          // Include any in-memory mock/fallback orders that do not exist in the database response
          const dbIds = new Set(rows.map((r) => r.id));
          const dbOrderNumbers = new Set(rows.map((r) => r.order_number));
          const memoryOnly = inMemoryOrders
            .filter((m) => !dbIds.has(m.id) && !dbOrderNumbers.has(m.orderNumber))
            .map((order) => ({
              ...order,
              remainingMinutes: calculateRemainingMinutes(order.startedAt, order.estimatedDurationMinutes),
            }));

          return { success: true, data: [...mapped, ...memoryOnly] };
        }
      } catch (clientErr) {
        console.warn('[Workshop Action] Supabase fetch fallback to in-memory:', clientErr);
      }
    }

    return {
      success: true,
      data: inMemoryOrders.map((order) => ({
        ...order,
        remainingMinutes: calculateRemainingMinutes(order.startedAt, order.estimatedDurationMinutes),
      })),
    };
  } catch (err) {
    console.error('[Workshop Action] Exception in fetchWorkshopOrdersAction:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown exception',
    };
  }
}

async function syncOrderStatusToDatabase(
  orderId: string,
  newStatus: WorkOrderStatus,
  now: string,
  existingOrder?: DetailedWorkOrder,
  notes?: string
): Promise<void> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return;
  }
  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updates: Record<string, any> = {
      status: newStatus,
      updated_at: now,
    };
    if (notes) updates.notes = notes;
    if (newStatus === 'IN PROGRESS' && !existingOrder?.startedAt) {
      updates.started_at = now;
    }
    if (newStatus === 'COMPLETED') {
      updates.completed_at = now;
    }

    if (UUID_REGEX.test(orderId)) {
      await supabase.from('work_orders').update(updates).eq('id', orderId);
    } else {
      await supabase.from('work_orders').update(updates).eq('order_number', orderId);
    }

    // Synchronize service bay status if linked
    if (existingOrder?.bayId) {
      let bayStatus = 'QUEUED';
      if (newStatus === 'COMPLETED' || newStatus === 'CANCELLED') {
        bayStatus = 'AVAILABLE';
      } else if (newStatus === 'IN PROGRESS' || newStatus === 'PENDING_PARTS') {
        bayStatus = 'OCCUPIED';
      }

      await supabase.from('service_bays').update({ status: bayStatus, updated_at: now }).eq('id', existingOrder.bayId);
    }

    // Broadcast Realtime status change
    try {
      const channel = supabase.channel('operational-intelligence');
      await channel.send({
        type: 'broadcast',
        event: 'WORK_ORDER_UPDATED',
        payload: {
          id: orderId,
          status: newStatus,
          updated_at: now,
        },
      });
      await channel.send({
        type: 'broadcast',
        event: 'WORK_ORDER_STATUS_CHANGED',
        payload: {
          id: orderId,
          status: newStatus,
          updated_at: now,
        },
      });
    } catch {
      // Non-blocking
    }
  } catch (dbErr) {
    console.warn('[Workshop Action] Supabase update warning:', dbErr);
  }
}

function getFallbackOrderStatus(order?: DetailedWorkOrder) {
  return order ? { status: order.status, mechanicId: order.mechanicId } : undefined;
}

/**
 * Updates a work order status with state machine validation and bay synchronization.
 */
async function fetchCurrentOrderStatusFromDb(
  orderId: string,
  existingOrder?: DetailedWorkOrder
): Promise<{ status?: WorkOrderStatus; mechanicId?: string | null } | undefined> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return getFallbackOrderStatus(existingOrder);
  }
  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();
    const baseQuery = supabase.from('work_orders').select('id, order_number, status, mechanic_id, bay_id, started_at');
    const query = UUID_REGEX.test(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_number', orderId);

    const { data: dbOrder, error: fetchErr } = await query.maybeSingle();
    if (fetchErr) {
      console.error('[Workshop Action] Supabase status check fetch error:', fetchErr);
    }
    if (!dbOrder?.status) return getFallbackOrderStatus(existingOrder);

    const currentStatus = dbOrder.status as WorkOrderStatus;
    if (existingOrder) {
      existingOrder.status = currentStatus;
      if (dbOrder.bay_id) existingOrder.bayId = dbOrder.bay_id;
      if (dbOrder.mechanic_id) existingOrder.mechanicId = dbOrder.mechanic_id;
    }
    return {
      status: currentStatus,
      mechanicId: dbOrder.mechanic_id ?? existingOrder?.mechanicId ?? null,
    };
  } catch (err) {
    console.warn('[Workshop Action] Supabase status check warning:', err);
    return getFallbackOrderStatus(existingOrder);
  }
}

function updateOrderStatusInMemory(
  orderId: string,
  newStatus: WorkOrderStatus,
  now: string,
  notes?: string
): void {
  inMemoryOrders = inMemoryOrders.map((order) => {
    if (order.id !== orderId && order.orderNumber !== orderId) {
      return order;
    }
    return {
      ...order,
      status: newStatus,
      startedAt: newStatus === 'IN PROGRESS' && !order.startedAt ? now : order.startedAt,
      completedAt: newStatus === 'COMPLETED' ? now : order.completedAt,
      notes: notes ?? order.notes,
      updatedAt: now,
    };
  });
}

/**
 * Updates a work order status with state machine validation and bay synchronization.
 */
export async function updateWorkshopOrderStatusAction(
  orderId: string,
  newStatus: WorkOrderStatus,
  notes?: string
): Promise<WorkshopActionResult<{ orderId: string; status: WorkOrderStatus; updatedAt: string }>> {
  const now = new Date().toISOString();

  // Find target order and retrieve true current status and mechanic assignment
  const existingOrder = inMemoryOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
  const currentDbState = await fetchCurrentOrderStatusFromDb(orderId, existingOrder);
  const currentStatus = currentDbState?.status ?? existingOrder?.status;
  const currentMechanicId = currentDbState?.mechanicId ?? existingOrder?.mechanicId;

  // Strict Start Precondition Guard (SIAA-123)
  if (newStatus === 'IN PROGRESS') {
    if (!currentMechanicId || currentMechanicId.trim() === '') {
      return {
        success: false,
        error: 'Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting',
      };
    }
  }

  if (currentStatus && !validateWorkOrderStatusTransition(currentStatus, newStatus)) {
    return {
      success: false,
      error: `Invalid status transition from ${currentStatus} to ${newStatus}`,
    };
  }

  updateOrderStatusInMemory(orderId, newStatus, now, notes);

  try {
    await syncOrderStatusToDatabase(orderId, newStatus, now, existingOrder, notes);
    await safeRevalidatePaths();

    return {
      success: true,
      data: {
        orderId,
        status: newStatus,
        updatedAt: now,
      },
    };
  } catch (err) {
    console.error('[Workshop Action] Exception in updateWorkshopOrderStatusAction:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown exception',
    };
  }
}

async function broadcastWorkOrderAssigned(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  order: DetailedWorkOrder,
  now: string
): Promise<void> {
  try {
    const channel = supabase.channel('operational-intelligence');
    await channel.send({
      type: 'broadcast',
      event: 'WORK_ORDER_ASSIGNED',
      payload: {
        id: order.id,
        order_number: order.orderNumber,
        mechanic_id: order.mechanicId,
        mechanic_name: order.mechanicName,
        bay_id: order.bayId,
        bay_name: order.bayName,
        status: order.status,
        updated_at: now,
      },
    });
  } catch (broadcastErr) {
    console.warn('[Workshop Action] Supabase Realtime broadcast warning:', broadcastErr);
  }
}

async function executeDbClaimWorkOrder(
  orderId: string,
  mechanicId: string,
  mechanicName: string,
  autoStart: boolean,
  now: string
): Promise<DetailedWorkOrder | undefined> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return undefined;
  }
  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();

    const baseQuery = supabase
      .from('work_orders')
      .select(`
        *,
        service_bays ( name ),
        profiles:mechanic_id ( id, full_name )
      `);
    const query = UUID_REGEX.test(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_number', orderId);

    const { data: dbOrder, error: fetchErr } = await query.maybeSingle();
    if (fetchErr) {
      console.error('[Workshop Action] Supabase claim fetch error:', fetchErr);
      return undefined;
    }
    if (!dbOrder) return undefined;

    const nextStatus = autoStart && (dbOrder.status === 'QUEUED' || !dbOrder.status)
      ? 'IN PROGRESS'
      : (dbOrder.status || 'QUEUED');

    // Normalize and verify mechanicId against profiles table to prevent foreign key constraint violations
    const canonicalMechanicId = normalizeProfileId(mechanicId) || mechanicId || DANTE_REYES_PROFILE_ID;
    let targetMechanicId = canonicalMechanicId;

    try {
      const { data: profileCheck } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', targetMechanicId)
        .maybeSingle();

      if (!profileCheck) {
        const { data: nameMatch } = await supabase
          .from('profiles')
          .select('id')
          .ilike('full_name', `%${mechanicName}%`)
          .maybeSingle();
        targetMechanicId = nameMatch?.id || DANTE_REYES_PROFILE_ID;
      }
    } catch {
      targetMechanicId = DANTE_REYES_PROFILE_ID;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updates: Record<string, any> = {
      mechanic_id: targetMechanicId,
      status: nextStatus,
      updated_at: now,
    };
    if (nextStatus === 'IN PROGRESS' && !dbOrder.started_at) {
      updates.started_at = now;
    }

    const { error: updateErr } = await supabase
      .from('work_orders')
      .update(updates)
      .eq('id', dbOrder.id);

    if (updateErr) {
      console.error('[Workshop Action] Supabase claim update error:', {
        message: updateErr.message,
        details: updateErr.details,
        hint: updateErr.hint,
        code: updateErr.code,
      });
      return undefined;
    }

    if (dbOrder.bay_id && nextStatus === 'IN PROGRESS') {
      await supabase.from('service_bays').update({ status: 'OCCUPIED', updated_at: now }).eq('id', dbOrder.bay_id);
    }

    const row: DbWorkOrderRow = {
      ...dbOrder,
      mechanic_id: targetMechanicId,
      status: nextStatus,
      started_at: nextStatus === 'IN PROGRESS' ? (dbOrder.started_at ?? now) : dbOrder.started_at,
      updated_at: now,
    };

    const detailedOrder = mapDbRowToDetailedWorkOrder(row, mechanicName, now);
    await broadcastWorkOrderAssigned(supabase, detailedOrder, now);
    return detailedOrder;
  } catch (dbErr) {
    console.warn('[Workshop Action] Supabase claim update error:', dbErr);
    return undefined;
  }
}

function applyAssignmentInMemory(
  orderId: string,
  mechanicId: string,
  mechanicName: string,
  now: string,
  autoStart: boolean
): DetailedWorkOrder | undefined {
  const canonicalMechanicId = normalizeProfileId(mechanicId) || mechanicId || DANTE_REYES_PROFILE_ID;
  let updatedOrder: DetailedWorkOrder | undefined;

  inMemoryOrders = inMemoryOrders.map((order) => {
    if (order.id !== orderId && order.orderNumber !== orderId) {
      return order;
    }
    const nextStatus = autoStart && order.status === 'QUEUED' ? 'IN PROGRESS' : (order.status || 'QUEUED');
    const updated: DetailedWorkOrder = {
      ...order,
      mechanicId: canonicalMechanicId,
      mechanicName,
      status: nextStatus,
      startedAt: nextStatus === 'IN PROGRESS' ? (order.startedAt || now) : order.startedAt,
      updatedAt: now,
    };
    updatedOrder = updated;
    return updated;
  });

  return updatedOrder;
}

/**
 * Self-assigns ("Claims") an unassigned work order to the logged-in mechanic.
 */
export async function claimWorkOrderAction(
  orderId: string,
  mechanicId: string,
  mechanicName: string,
  autoStart = false
): Promise<WorkshopActionResult<DetailedWorkOrder>> {
  const canonicalMechanicId = normalizeProfileId(mechanicId) || mechanicId || DANTE_REYES_PROFILE_ID;
  const now = new Date().toISOString();
  let updatedTarget = await executeDbClaimWorkOrder(orderId, canonicalMechanicId, mechanicName, autoStart, now);

  const inMemoryTarget = applyAssignmentInMemory(orderId, canonicalMechanicId, mechanicName, now, autoStart);
  updatedTarget ??= inMemoryTarget;

  if (updatedTarget && !inMemoryTarget) {
    inMemoryOrders.unshift(updatedTarget);
  }

  if (!updatedTarget) {
    return { success: false, error: `Work order not found: ${orderId}` };
  }

  await safeRevalidatePaths();
  return { success: true, data: updatedTarget };
}

let inMemoryOnShiftMechanics: import('./intake-dispatch-contracts.ts').OnShiftMechanic[] = [];

export function setInMemoryOnShiftMechanics(
  mechanics: import('./intake-dispatch-contracts.ts').OnShiftMechanic[]
): void {
  inMemoryOnShiftMechanics = [...mechanics];
}

export function resetInMemoryOnShiftMechanics(): void {
  inMemoryOnShiftMechanics = [];
}

export const DEFAULT_ON_SHIFT_MECHANICS: import('./intake-dispatch-contracts.ts').OnShiftMechanic[] = [
  {
    id: DANTE_REYES_PROFILE_ID,
    name: 'Dante Reyes',
    email: 'mechanic1@swift.local',
    role: 'mechanic',
    status: 'on_shift',
    clockInTime: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  },
];

async function querySupabaseOnShiftMechanics(): Promise<
  import('./intake-dispatch-contracts.ts').OnShiftMechanic[] | null
> {
  const { createAdminClient } = await import('../supabase/server.ts');
  const supabase = createAdminClient();

  const { data: shiftRows, error: shiftErr } = await supabase
    .from('staff_shifts')
    .select('id, profile_id, status, clock_in')
    .eq('status', 'on_shift');

  if (shiftErr || !shiftRows) return null;

  const profileIds = Array.from(new Set(shiftRows.map((s) => s.profile_id).filter(Boolean)));
  if (profileIds.length === 0) return [];

  const { data: profileRows, error: profErr } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, status')
    .in('id', profileIds)
    .eq('role', 'mechanic');

  if (profErr || !profileRows) return [];

  const shiftMap = new Map(shiftRows.map((s) => [s.profile_id, s]));
  return profileRows
    .filter((p) => p.status !== 'Inactive')
    .map((p) => ({
      id: p.id,
      name: p.full_name || 'Mechanic',
      email: p.email,
      role: 'mechanic' as const,
      status: 'on_shift' as const,
      clockInTime: shiftMap.get(p.id)?.clock_in || new Date().toISOString(),
    }));
}

/**
 * Fetches all workshop technicians who are currently clocked in (status = 'on_shift').
 * Queries public.staff_shifts and public.profiles, with mock fallback for offline resilience.
 */
export async function fetchOnShiftMechanicsAction(): Promise<
  WorkshopActionResult<import('./intake-dispatch-contracts.ts').OnShiftMechanic[]>
> {
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      try {
        const mechanics = await querySupabaseOnShiftMechanics();
        if (mechanics !== null) {
          return { success: true, data: mechanics };
        }
      } catch (dbErr) {
        console.warn('[Workshop Action] Supabase on-shift mechanics query warning:', dbErr);
      }
    }

    return { success: true, data: inMemoryOnShiftMechanics };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown exception fetching on-shift mechanics',
      data: inMemoryOnShiftMechanics,
    };
  }
}

async function executeDbAssignMechanic(
  orderId: string,
  mechanicId: string,
  mechanicName: string,
  now: string
): Promise<DetailedWorkOrder | undefined> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return undefined;
  }
  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();

    const baseQuery = supabase
      .from('work_orders')
      .select(`
        *,
        service_bays (
          name
        ),
        profiles:mechanic_id (
          id,
          full_name
        )
      `);
    const query = UUID_REGEX.test(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_number', orderId);

    const { data: dbOrder, error: fetchErr } = await query.maybeSingle();
    if (fetchErr) {
      console.error('[Workshop Action] Supabase assign fetch error:', fetchErr);
      return undefined;
    }
    if (!dbOrder) return undefined;

    const canonicalMechanicId = normalizeProfileId(mechanicId) || mechanicId || DANTE_REYES_PROFILE_ID;
    let targetMechanicId = canonicalMechanicId;

    try {
      const { data: profileCheck } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', targetMechanicId)
        .maybeSingle();

      if (!profileCheck) {
        const { data: nameMatch } = await supabase
          .from('profiles')
          .select('id')
          .ilike('full_name', `%${mechanicName}%`)
          .maybeSingle();
        targetMechanicId = nameMatch?.id || DANTE_REYES_PROFILE_ID;
      }
    } catch {
      targetMechanicId = DANTE_REYES_PROFILE_ID;
    }

    const { error: updateErr } = await supabase
      .from('work_orders')
      .update({
        mechanic_id: targetMechanicId,
        updated_at: now,
      })
      .eq('id', dbOrder.id);

    if (updateErr) {
      console.error('[Workshop Action] Supabase assign update error:', {
        message: updateErr.message,
        details: updateErr.details,
        hint: updateErr.hint,
        code: updateErr.code,
      });
      return undefined;
    }

    const row: DbWorkOrderRow = {
      ...dbOrder,
      mechanic_id: targetMechanicId,
      updated_at: now,
    };

    const detailedOrder = mapDbRowToDetailedWorkOrder(row, mechanicName, now);
    await broadcastWorkOrderAssigned(supabase, detailedOrder, now);
    return detailedOrder;
  } catch (dbErr) {
    console.warn('[Workshop Action] Supabase assign update warning:', dbErr);
    return undefined;
  }
}

/**
 * Admin On-Shift Mechanic Work Order Dispatch (SIAA-101 Scenario 3).
 * Directly assigns an unassigned or queued work order to a selected on-shift mechanic.
 * Updates public.work_orders, syncs in-memory state, and broadcasts over 'operational-intelligence'.
 */
export async function assignMechanicAction(
  orderId: string,
  mechanicId: string,
  mechanicName: string
): Promise<WorkshopActionResult<DetailedWorkOrder>> {
  const canonicalMechanicId = normalizeProfileId(mechanicId) || mechanicId || DANTE_REYES_PROFILE_ID;
  const now = new Date().toISOString();
  let updatedTarget = await executeDbAssignMechanic(orderId, canonicalMechanicId, mechanicName, now);

  const inMemoryTarget = applyAssignmentInMemory(orderId, canonicalMechanicId, mechanicName, now, false);
  updatedTarget ??= inMemoryTarget;

  if (updatedTarget && !inMemoryTarget) {
    inMemoryOrders.unshift(updatedTarget);
  }

  if (!updatedTarget) {
    return { success: false, error: `Work order not found: ${orderId}` };
  }

  await safeRevalidatePaths();
  return { success: true, data: updatedTarget };
}

export interface ServiceBayOption {
  id: string;
  name: string;
  status?: string;
}

/**
 * Fetches workshop service bays from Supabase, falling back to canonical mock bays.
 */
export async function fetchServiceBaysAction(): Promise<WorkshopActionResult<ServiceBayOption[]>> {
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      try {
        const { createAdminClient } = await import('../supabase/server.ts');
        const supabase = createAdminClient();
        const { data: bays, error } = await supabase
          .from('service_bays')
          .select('id, name, status, display_order')
          .order('display_order', { ascending: true });

        if (!error && bays && bays.length > 0) {
          return {
            success: true,
            data: bays.map((b) => ({
              id: b.id,
              name: b.name,
              status: b.status,
            })),
          };
        }
      } catch (dbErr) {
        console.warn('[Workshop Action] Supabase service bays fetch warning:', dbErr);
      }
    }

    return {
      success: true,
      data: MOCK_SERVICE_BAYS.map((b) => ({ id: b.id, name: b.name, status: b.status })),
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to fetch service bays',
      data: MOCK_SERVICE_BAYS.map((b) => ({ id: b.id, name: b.name, status: b.status })),
    };
  }
}

export interface WorkOrderAssignmentUpdate {
  mechanicId?: string | null;
  mechanicName?: string | null;
  bayId?: string | null;
  bayName?: string | null;
}

async function resolveDbMechanicId(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  mechanicId: string,
  mechanicName: string
): Promise<string> {
  const canonicalMechanicId = normalizeProfileId(mechanicId) || mechanicId || DANTE_REYES_PROFILE_ID;
  try {
    const { data: profileCheck } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', canonicalMechanicId)
      .maybeSingle();

    if (profileCheck) return canonicalMechanicId;

    const { data: nameMatch } = await supabase
      .from('profiles')
      .select('id')
      .ilike('full_name', `%${mechanicName}%`)
      .maybeSingle();
    return nameMatch?.id || DANTE_REYES_PROFILE_ID;
  } catch {
    return DANTE_REYES_PROFILE_ID;
  }
}

async function resolveDbServiceBay(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  bayId: string | null,
  bayName?: string | null
): Promise<{ id: string | null; name: string }> {
  if (!bayId) {
    return { id: null, name: 'Unassigned Bay' };
  }

  try {
    const { data: bayById } = await supabase
      .from('service_bays')
      .select('id, name')
      .eq('id', bayId)
      .maybeSingle();

    if (bayById) {
      return { id: bayById.id, name: bayById.name };
    }

    if (bayName) {
      const { data: allBays } = await supabase
        .from('service_bays')
        .select('id, name');

      const matched = matchServiceBay(
        bayName,
        (allBays ?? []).map((b: { id: string; name: string }) => ({ id: b.id, name: b.name }))
      );
      if (matched) {
        return { id: matched.id, name: matched.name };
      }
    }
  } catch (err) {
    console.warn('[Workshop Action] Service bay lookup warning:', err);
  }

  return { id: bayId, name: bayName || 'Unassigned Bay' };
}

async function syncServiceBaysAfterReassignment(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  workOrderDbId: string,
  orderStatus: string,
  previousBayId: string | null,
  nextBayId: string | null,
  now: string
): Promise<void> {
  if (previousBayId === nextBayId) return;

  try {
    if (previousBayId) {
      const { data: otherOrders } = await supabase
        .from('work_orders')
        .select('id, status')
        .eq('bay_id', previousBayId)
        .neq('id', workOrderDbId)
        .in('status', ['IN PROGRESS', 'PENDING_PARTS', 'QUEUED']);

      let prevBayStatus = 'AVAILABLE';
      if (otherOrders && otherOrders.length > 0) {
        const hasActive = otherOrders.some(
          (o: { status: string }) => o.status === 'IN PROGRESS' || o.status === 'PENDING_PARTS'
        );
        prevBayStatus = hasActive ? 'OCCUPIED' : 'QUEUED';
      }

      await supabase
        .from('service_bays')
        .update({ status: prevBayStatus, updated_at: now })
        .eq('id', previousBayId);
    }

    if (nextBayId) {
      let nextBayStatus: string | null = null;
      if (orderStatus === 'IN PROGRESS' || orderStatus === 'PENDING_PARTS') {
        nextBayStatus = 'OCCUPIED';
      } else if (orderStatus === 'QUEUED') {
        nextBayStatus = 'QUEUED';
      }

      if (nextBayStatus) {
        await supabase
          .from('service_bays')
          .update({ status: nextBayStatus, updated_at: now })
          .eq('id', nextBayId);
      }
    }
  } catch (baySyncErr) {
    console.warn('[Workshop Action] Service bay status sync warning:', baySyncErr);
  }
}

async function prepareDbAssignmentUpdates(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  dbOrder: DbWorkOrderRow,
  assignment: WorkOrderAssignmentUpdate,
  now: string
): Promise<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  updates: Record<string, any>;
  nextMechanicId: string | null;
  nextMechanicName: string | undefined;
  nextBayId: string | null;
  nextBayName: string | null;
}> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updates: Record<string, any> = { updated_at: now };
  let nextMechanicId = dbOrder.mechanic_id ?? null;
  const nextMechanicName = assignment.mechanicName ?? undefined;

  if (assignment.mechanicId && assignment.mechanicName) {
    nextMechanicId = await resolveDbMechanicId(supabase, assignment.mechanicId, assignment.mechanicName);
    updates.mechanic_id = nextMechanicId;
  }

  let nextBayId = dbOrder.bay_id ?? null;
  let nextBayName = dbOrder.service_bays?.name ?? null;

  if (assignment.bayId !== undefined) {
    const resolvedBay = await resolveDbServiceBay(supabase, assignment.bayId, assignment.bayName);
    nextBayId = resolvedBay.id;
    nextBayName = resolvedBay.id ? resolvedBay.name : null;
    updates.bay_id = nextBayId;
  }

  return { updates, nextMechanicId, nextMechanicName, nextBayId, nextBayName };
}

async function executeDbUpdateWorkOrderAssignment(
  orderId: string,
  assignment: WorkOrderAssignmentUpdate,
  now: string
): Promise<DetailedWorkOrder | undefined> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return undefined;
  }

  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();

    const baseQuery = supabase
      .from('work_orders')
      .select(`
        *,
        service_bays (
          name
        ),
        profiles:mechanic_id (
          id,
          full_name
        )
      `);
    const query = UUID_REGEX.test(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_number', orderId);

    const { data: dbOrder, error: fetchErr } = await query.maybeSingle();
    if (fetchErr || !dbOrder) {
      if (fetchErr) console.error('[Workshop Action] Supabase assignment fetch error:', fetchErr);
      return undefined;
    }

    const { updates, nextMechanicId, nextMechanicName, nextBayId, nextBayName } =
      await prepareDbAssignmentUpdates(supabase, dbOrder as DbWorkOrderRow, assignment, now);

    const { error: updateErr } = await supabase
      .from('work_orders')
      .update(updates)
      .eq('id', dbOrder.id);

    if (updateErr) {
      console.error('[Workshop Action] Supabase assignment update error:', {
        message: updateErr.message,
        details: updateErr.details,
        hint: updateErr.hint,
        code: updateErr.code,
      });
      return undefined;
    }

    if (assignment.bayId !== undefined) {
      await syncServiceBaysAfterReassignment(
        supabase,
        dbOrder.id,
        dbOrder.status || 'QUEUED',
        (dbOrder.bay_id as string | null) ?? null,
        nextBayId,
        now
      );
    }

    const row: DbWorkOrderRow = {
      ...dbOrder,
      mechanic_id: nextMechanicId,
      bay_id: nextBayId,
      service_bays: nextBayName ? { name: nextBayName } : null,
      updated_at: now,
    };

    const detailedOrder = mapDbRowToDetailedWorkOrder(row, nextMechanicName, now);
    if (assignment.bayId !== undefined && !nextBayId) {
      detailedOrder.bayName = 'Unassigned Bay';
    }
    await broadcastWorkOrderAssigned(supabase, detailedOrder, now);
    return detailedOrder;
  } catch (dbErr) {
    console.warn('[Workshop Action] Supabase assignment update warning:', dbErr);
    return undefined;
  }
}

function applyWorkOrderAssignmentInMemory(
  orderId: string,
  assignment: WorkOrderAssignmentUpdate,
  now: string
): DetailedWorkOrder | undefined {
  let updatedOrder: DetailedWorkOrder | undefined;

  inMemoryOrders = inMemoryOrders.map((order) => {
    if (order.id !== orderId && order.orderNumber !== orderId) {
      return order;
    }

    const nextMechanicId =
      assignment.mechanicId && assignment.mechanicName
        ? normalizeProfileId(assignment.mechanicId) || assignment.mechanicId
        : order.mechanicId;
    const nextMechanicName =
      assignment.mechanicId && assignment.mechanicName ? assignment.mechanicName : order.mechanicName;

    let nextBayId = order.bayId;
    let nextBayName = order.bayName;
    if (assignment.bayId !== undefined) {
      nextBayId = assignment.bayId || null;
      if (!nextBayId) {
        nextBayName = 'Unassigned Bay';
      } else {
        const mockBay = MOCK_SERVICE_BAYS.find((b) => b.id === nextBayId);
        nextBayName = assignment.bayName || mockBay?.name || order.bayName || 'Assigned Bay';
      }
    }

    const updated: DetailedWorkOrder = {
      ...order,
      mechanicId: nextMechanicId,
      mechanicName: nextMechanicName,
      bayId: nextBayId,
      bayName: nextBayName,
      updatedAt: now,
    };
    updatedOrder = updated;
    return updated;
  });

  return updatedOrder;
}

/**
 * Updates a work order's assigned mechanic and/or service bay.
 */
export async function updateWorkOrderAssignmentAction(
  orderId: string,
  assignment: WorkOrderAssignmentUpdate
): Promise<WorkshopActionResult<DetailedWorkOrder>> {
  const now = new Date().toISOString();
  let updatedTarget = await executeDbUpdateWorkOrderAssignment(orderId, assignment, now);

  const inMemoryTarget = applyWorkOrderAssignmentInMemory(orderId, assignment, now);
  updatedTarget ??= inMemoryTarget;

  if (updatedTarget && !inMemoryTarget) {
    inMemoryOrders.unshift(updatedTarget);
  }

  if (!updatedTarget) {
    return { success: false, error: `Work order not found: ${orderId}` };
  }

  await safeRevalidatePaths();
  return { success: true, data: updatedTarget };
}

function validateLaborTasksArray(tasks: unknown): string | null {
  if (!Array.isArray(tasks)) {
    return 'Labor tasks must be an array';
  }

  for (let i = 0; i < tasks.length; i++) {
    const item = tasks[i];
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      typeof item.description !== 'string' ||
      typeof item.completed !== 'boolean'
    ) {
      return `Invalid labor task item at index ${i}`;
    }
  }

  return null;
}

async function broadcastLaborTasksUpdate(
  orderId: string,
  orderNumber: string | undefined,
  tasks: WorkOrderLaborTask[],
  now: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any
): Promise<void> {
  try {
    const channel = supabase.channel('operational-intelligence');
    const payload = {
      id: orderId,
      orderId,
      order_number: orderNumber,
      orderNumber,
      labor_tasks: tasks,
      laborTasks: tasks,
      updated_at: now,
      updatedAt: now,
    };

    await channel.send({
      type: 'broadcast',
      event: 'WORK_ORDER_UPDATED',
      payload,
    });

    await channel.send({
      type: 'broadcast',
      event: 'WORK_ORDER_LABOR_TASKS_UPDATED',
      payload,
    });
  } catch {
    // Non-blocking broadcast
  }
}

async function findDbWorkOrderForTasks(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  orderId: string
): Promise<{ id: string; order_number: string } | null> {
  const baseQuery = supabase.from('work_orders').select('id, order_number');
  const query = UUID_REGEX.test(orderId) ? baseQuery.eq('id', orderId) : baseQuery.eq('order_number', orderId);
  const { data: dbOrder, error: fetchErr } = await query.maybeSingle();

  if (fetchErr) {
    console.error('[Workshop Action] Supabase fetch error in executeDbUpdateLaborTasks:', fetchErr);
  }
  return dbOrder;
}

function resolveOrderTarget(
  dbOrder: { id: string; order_number: string } | null,
  inMemoryTarget: DetailedWorkOrder | undefined,
  orderId: string
): { targetId?: string; orderNumber?: string } {
  const orderNumber = dbOrder?.order_number ?? inMemoryTarget?.orderNumber;
  const targetId = dbOrder?.id ?? (UUID_REGEX.test(orderId) ? orderId : inMemoryTarget?.id);
  return { targetId, orderNumber };
}

function formatUpdateError(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return typeof error === 'object' && error !== null && Object.keys(error).length > 0
    ? JSON.stringify(error)
    : 'Database update failed';
}

async function executeDbUpdateLaborTasks(
  orderId: string,
  tasks: WorkOrderLaborTask[],
  now: string,
  inMemoryTarget?: DetailedWorkOrder
): Promise<{ success: boolean; orderNumber?: string; error?: string }> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return { success: true };
  }

  try {
    const { createAdminClient } = await import('../supabase/server.ts');
    const supabase = createAdminClient();

    const dbOrder = await findDbWorkOrderForTasks(supabase, orderId);
    const { targetId, orderNumber } = resolveOrderTarget(dbOrder, inMemoryTarget, orderId);

    if (!targetId) {
      return { success: false, error: `Work order not found: ${orderId}` };
    }

    const { error: updateErr } = await supabase
      .from('work_orders')
      .update({ labor_tasks: tasks, updated_at: now })
      .eq('id', targetId);

    if (updateErr) {
      console.error('[Workshop Action] Supabase update labor_tasks error:', updateErr);
      if (!inMemoryTarget) {
        return { success: false, error: `Database update failed: ${formatUpdateError(updateErr)}` };
      }
    }

    await broadcastLaborTasksUpdate(targetId, orderNumber, tasks, now, supabase);

    return { success: true, orderNumber };
  } catch (err) {
    console.warn('[Workshop Action] Supabase executeDbUpdateLaborTasks warning:', err);
    if (!inMemoryTarget) {
      return { success: false, error: `Failed to update labor tasks: ${err instanceof Error ? err.message : String(err)}` };
    }
    return { success: true };
  }
}

/**
 * Persists diagnostic & labor checklist tasks for a work order (SIAA-124).
 * Updates in-memory store and Supabase database, and broadcasts realtime event.
 */
export async function updateWorkOrderLaborTasksAction(
  orderId: string,
  tasks: WorkOrderLaborTask[]
): Promise<WorkshopActionResult<{ orderId: string; laborTasks: WorkOrderLaborTask[]; updatedAt: string }>> {
  const validationError = validateLaborTasksArray(tasks);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const now = new Date().toISOString();
  const inMemoryTarget = inMemoryOrders.find((o) => o.id === orderId || o.orderNumber === orderId);

  let foundInMemory = false;
  inMemoryOrders = inMemoryOrders.map((order) => {
    if (order.id !== orderId && order.orderNumber !== orderId) {
      return order;
    }
    foundInMemory = true;
    return { ...order, laborTasks: tasks, updatedAt: now };
  });

  const dbRes = await executeDbUpdateLaborTasks(orderId, tasks, now, inMemoryTarget);
  if (!dbRes.success) {
    return { success: false, error: dbRes.error };
  }

  if (!foundInMemory && !dbRes.orderNumber) {
    return { success: false, error: `Work order not found: ${orderId}` };
  }

  await safeRevalidatePaths();

  return {
    success: true,
    data: {
      orderId,
      laborTasks: tasks,
      updatedAt: now,
    },
  };
}
