import type { CheckoutPayload, CheckoutItemPayload } from '../types/transaction.ts';
import type { DetailedWorkOrder } from '../types/workshop.ts';
import { appendInMemoryWorkOrder } from '../workshop/workshop-actions.ts';
import {
  resolveCanonicalServiceBay,
  type BayOption,
  type LaborServiceBayLookup,
} from '../workshop/bay-resolver.ts';
import { MOCK_SERVICE_BAYS } from '../workshop/workshop-mock-data.ts';
import { MOCK_SERVICES } from '../mock-data/services.ts';

export interface AutoProvisionResult {
  created: number;
  workOrderNumbers: string[];
  workOrders: DetailedWorkOrder[];
}

function generateWorkOrderNumber(seedOffset = 0): string {
  const year = new Date().getFullYear();
  let randomSuffix = 1000 + seedOffset;
  try {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    randomSuffix = 1000 + (array[0] % 9000) + seedOffset;
  } catch {
    randomSuffix = 1000 + (Date.now() % 9000) + seedOffset;
  }
  return `WO-${year}-${randomSuffix}`;
}

async function loadBayResolutionCatalog(): Promise<{
  serviceBays: BayOption[];
  laborServices: LaborServiceBayLookup[];
}> {
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      const { createAdminClient } = await import('../supabase/server.ts');
      const supabase = createAdminClient();

      const [baysRes, servicesRes] = await Promise.all([
        supabase.from('service_bays').select('id, name').order('display_order', { ascending: true }),
        supabase.from('labor_services').select('code, name, bay'),
      ]);

      const serviceBays: BayOption[] =
        !baysRes.error && baysRes.data && baysRes.data.length > 0
          ? baysRes.data.map((b) => ({ id: b.id, name: b.name }))
          : MOCK_SERVICE_BAYS.map((b) => ({ id: b.id, name: b.name }));

      const laborServices: LaborServiceBayLookup[] =
        !servicesRes.error && servicesRes.data && servicesRes.data.length > 0
          ? servicesRes.data.map((s) => ({ code: s.code, name: s.name, bay: s.bay }))
          : MOCK_SERVICES;

      return { serviceBays, laborServices };
    }
  } catch (err) {
    console.warn('[WorkOrderBridge] Service bay catalog lookup warning:', err);
  }

  return {
    serviceBays: MOCK_SERVICE_BAYS.map((b) => ({ id: b.id, name: b.name })),
    laborServices: MOCK_SERVICES,
  };
}

/**
 * Automatically provisions active work order records in the database and in-memory cache
 * whenever a completed POS checkout contains workshop labor service line items.
 *
 * Honors SIAA-100 scenarios:
 * - Scenario 1: Auto-provisioning work orders from POS labor items (status: QUEUED).
 * - Scenario 2: Realtime broadcast trigger on 'operational-intelligence'.
 * - Scenario 3: Unassigned work order claim flow (mechanic_id = null).
 * - Scenario 4: Pure parts transactions skip work order creation (returns 0).
 */
export async function autoProvisionWorkOrdersFromCheckout(
  payload: CheckoutPayload,
  receiptNumber: string
): Promise<AutoProvisionResult> {
  const serviceItems = (payload.items || []).filter(
    (item: CheckoutItemPayload) => item.itemType === 'service'
  );

  // Scenario 4: Pure physical parts checkout skips work order creation
  if (serviceItems.length === 0) {
    return {
      created: 0,
      workOrderNumbers: [],
      workOrders: [],
    };
  }

  const now = new Date().toISOString();
  const createdOrders: DetailedWorkOrder[] = [];
  const orderNumbers: string[] = [];
  const { serviceBays, laborServices } = await loadBayResolutionCatalog();

  for (let i = 0; i < serviceItems.length; i++) {
    const item = serviceItems[i];
    const orderNumber = generateWorkOrderNumber(i);
    const { bayId, bayName } = resolveCanonicalServiceBay({
      explicitBay: item.bay,
      serviceCode: item.itemSkuOrCode,
      serviceName: item.itemName,
      serviceBays,
      laborServices,
    });

    const customerName = payload.customerName?.trim() || 'Walk-in Customer';
    const customerPhone = payload.customerPhone?.trim() || '0917-000-0000';
    const vehicleModel = payload.vehicleModel?.trim() || 'Motorcycle (General)';
    const plateNumber = payload.plateNumber?.trim() || 'FOR-REG';
    const notes =
      payload.notes?.trim() ||
      payload.technicianNotes?.trim() ||
      `POS Fast-lane Checkout: ${item.itemName} (Receipt #${receiptNumber})`;

    // Generate unique ID
    let orderId: string;
    try {
      orderId = crypto.randomUUID();
    } catch {
      orderId = `wo-${Date.now()}-${i}`;
    }

    const newWorkOrder: DetailedWorkOrder = {
      id: orderId,
      orderNumber,
      bayId,
      bayName,
      customerName,
      customerPhone,
      vehicleModel,
      plateNumber,
      serviceCode: item.itemSkuOrCode,
      serviceName: item.itemName,
      mechanicId: null, // Scenario 3: Unassigned
      status: 'QUEUED', // Scenario 1: QUEUED
      estimatedDurationMinutes: 30,
      startedAt: null,
      completedAt: null,
      notes,
      laborTasks: [
        {
          id: '1',
          description: `Execute ${item.itemName}`,
          completed: false,
        },
      ],
      requiredParts: [],
      createdAt: now,
      updatedAt: now,
    };

    // 1. Database Persistence (Supabase PostgreSQL)
    try {
      if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
        const { createAdminClient } = await import('../supabase/server.ts');
        const supabase = createAdminClient();

        const { error: insertError } = await supabase.from('work_orders').insert({
          id: newWorkOrder.id,
          order_number: newWorkOrder.orderNumber,
          bay_id: newWorkOrder.bayId,
          customer_name: newWorkOrder.customerName,
          customer_phone: newWorkOrder.customerPhone,
          vehicle_model: newWorkOrder.vehicleModel,
          plate_number: newWorkOrder.plateNumber,
          service_code: newWorkOrder.serviceCode,
          service_name: newWorkOrder.serviceName,
          mechanic_id: null,
          status: 'QUEUED',
          estimated_duration_minutes: newWorkOrder.estimatedDurationMinutes,
          notes: newWorkOrder.notes,
          customer_complaints: payload.notes || payload.technicianNotes || newWorkOrder.notes,
          created_at: now,
          updated_at: now,
        });

        if (insertError) {
          console.error('[WorkOrderBridge] Supabase work order insert error:', insertError);
        }

        // Scenario 2: Supabase Realtime broadcast on 'operational-intelligence'
        try {
          const channel = supabase.channel('operational-intelligence');
          await channel.send({
            type: 'broadcast',
            event: 'WORK_ORDER_CREATED',
            payload: {
              id: newWorkOrder.id,
              order_number: newWorkOrder.orderNumber,
              bay_id: newWorkOrder.bayId,
              bay_name: newWorkOrder.bayName,
              customer_name: newWorkOrder.customerName,
              customer_phone: newWorkOrder.customerPhone,
              customerPhone: newWorkOrder.customerPhone,
              vehicle_model: newWorkOrder.vehicleModel,
              plate_number: newWorkOrder.plateNumber,
              service_code: newWorkOrder.serviceCode,
              service_name: newWorkOrder.serviceName,
              mechanic_id: null,
              status: 'QUEUED',
              estimated_duration_minutes: newWorkOrder.estimatedDurationMinutes,
              notes: newWorkOrder.notes,
              created_at: now,
              updated_at: now,
            },
          });
        } catch (broadcastErr) {
          console.warn('[WorkOrderBridge] Supabase Realtime broadcast warning:', broadcastErr);
        }
      }
    } catch (dbErr) {
      console.warn('[WorkOrderBridge] Database insert error (fallback will apply):', dbErr);
    }

    // 2. In-Memory Cache Persistence (Resilient for tests & offline dev)
    appendInMemoryWorkOrder(newWorkOrder);

    createdOrders.push(newWorkOrder);
    orderNumbers.push(orderNumber);
  }

  return {
    created: createdOrders.length,
    workOrderNumbers: orderNumbers,
    workOrders: createdOrders,
  };
}
