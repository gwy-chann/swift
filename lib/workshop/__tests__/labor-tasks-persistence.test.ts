import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  updateWorkOrderLaborTasksAction,
  updateWorkshopOrderStatusAction,
  fetchWorkshopOrdersAction,
  resetInMemoryWorkOrders,
} from '../workshop-actions.ts';
import type { DetailedWorkOrder, WorkOrderLaborTask } from '../../types/workshop.ts';

const DANTE_REYES_ID = '00000000-0000-0000-0000-000000000002';

const BASE_TEST_ORDER: DetailedWorkOrder = {
  id: 'c3607c93-ee23-4e28-a2a8-98ce661c642a',
  orderNumber: 'WO-2026-2545',
  bayId: 'e0000000-0000-0000-0000-000000000001',
  bayName: 'Bay 1 (Quick Bay)',
  customerName: 'Roberto Garcia',
  customerPhone: '0917-888-9999',
  vehicleModel: 'Honda Click 125i',
  plateNumber: 'XYZ-9876',
  serviceCode: 'SRV-BRK-02',
  serviceName: 'Brake Caliper Flush & Bleeding',
  mechanicId: DANTE_REYES_ID,
  mechanicName: 'Dante Reyes',
  status: 'IN PROGRESS',
  estimatedDurationMinutes: 45,
  remainingMinutes: 45,
  startedAt: '2026-11-30T16:04:29.704Z',
  completedAt: null,
  notes: 'Customer notes spongy front brake lever response.',
  laborTasks: [
    { id: '1', description: 'Initial diagnostic & safety check', completed: false },
    { id: '2', description: 'Execute scheduled repair service', completed: false },
    { id: '3', description: 'Post-service road test & inspection', completed: false },
  ],
  createdAt: '2026-11-30T16:04:29.704Z',
  updatedAt: '2026-11-30T16:04:29.704Z',
};

describe('SIAA-124: Diagnostic & Labor Checklist Persistence & State Invariants', () => {
  beforeEach(async () => {
    resetInMemoryWorkOrders([
      {
        ...BASE_TEST_ORDER,
        laborTasks: BASE_TEST_ORDER.laborTasks?.map((t) => ({ ...t })),
      },
    ]);

    try {
      const { createAdminClient } = await import('../../supabase/server.ts');
      const supabase = createAdminClient();
      await supabase
        .from('work_orders')
        .update({
          labor_tasks: BASE_TEST_ORDER.laborTasks,
          status: 'IN PROGRESS',
          mechanic_id: DANTE_REYES_ID,
        })
        .eq('id', BASE_TEST_ORDER.id);
    } catch {
      // Offline fallback
    }
  });

  describe('User Story 1: Persisting Checklist Toggles on Active Jobs', () => {
    it('persists labor task completion updates successfully for active job', async () => {
      const updatedTasks: WorkOrderLaborTask[] = [
        { id: '1', description: 'Initial diagnostic & safety check', completed: true },
        { id: '2', description: 'Execute scheduled repair service', completed: true },
        { id: '3', description: 'Post-service road test & inspection', completed: false },
      ];

      const res = await updateWorkOrderLaborTasksAction(BASE_TEST_ORDER.id, updatedTasks);

      assert.strictEqual(res.success, true, `Expected success but got: ${res.error}`);
      assert.ok(res.data);
      assert.strictEqual(res.data.orderId, BASE_TEST_ORDER.id);
      assert.deepStrictEqual(res.data.laborTasks, updatedTasks);

      // Verify in-memory state rehydration
      const ordersRes = await fetchWorkshopOrdersAction();
      assert.strictEqual(ordersRes.success, true);
      const order = ordersRes.data?.find((o) => o.id === BASE_TEST_ORDER.id);
      assert.ok(order, 'Expected to find work order');
      assert.strictEqual(order.laborTasks?.[0].completed, true);
      assert.strictEqual(order.laborTasks?.[1].completed, true);
      assert.strictEqual(order.laborTasks?.[2].completed, false);
    });

    it('rejects invalid labor tasks payload with meaningful error', async () => {
      // @ts-expect-error Testing invalid runtime input
      const res = await updateWorkOrderLaborTasksAction(BASE_TEST_ORDER.id, 'not-an-array');
      assert.strictEqual(res.success, false);
      assert.ok(res.error?.includes('array'));
    });

    it('rejects non-existent work order lookup gracefully', async () => {
      const nonExistentId = '00000000-0000-0000-0000-999999999999';
      const res = await updateWorkOrderLaborTasksAction(nonExistentId, [
        { id: '1', description: 'Task 1', completed: true },
      ]);
      assert.strictEqual(res.success, false);
      assert.ok(res.error?.includes('Work order not found'));
    });
  });

  describe('User Story 2: Non-Deceptive Initial State (No Fake Status Derivation)', () => {
    it('does not artificially mark task 1 as complete when job starts or when in QUEUED status', async () => {
      const queuedOrder: DetailedWorkOrder = {
        ...BASE_TEST_ORDER,
        id: 'd4708d04-ff34-5f39-b3b9-09df772d753b',
        orderNumber: 'WO-2026-9999',
        status: 'QUEUED',
        mechanicId: DANTE_REYES_ID,
        laborTasks: [
          { id: '1', description: 'Initial diagnostic & safety check', completed: false },
          { id: '2', description: 'Execute scheduled repair service', completed: false },
          { id: '3', description: 'Post-service road test & inspection', completed: false },
        ],
      };

      resetInMemoryWorkOrders([queuedOrder]);

      const ordersRes = await fetchWorkshopOrdersAction();
      const order = ordersRes.data?.find((o) => o.id === queuedOrder.id);
      assert.ok(order);
      // Ensure task 1 is NOT pre-marked complete
      assert.strictEqual(order.laborTasks?.[0].completed, false);
      assert.strictEqual(order.laborTasks?.[1].completed, false);
    });
  });

  describe('User Story 3: Status Transitions Retain Saved Checklist Progress', () => {
    it('preserves saved checklist items across PENDING_PARTS and IN PROGRESS transitions', async () => {
      // Step 1: Save task 1 as completed
      const initialTasks: WorkOrderLaborTask[] = [
        { id: '1', description: 'Initial diagnostic & safety check', completed: true },
        { id: '2', description: 'Execute scheduled repair service', completed: false },
        { id: '3', description: 'Post-service road test & inspection', completed: false },
      ];
      const saveRes = await updateWorkOrderLaborTasksAction(BASE_TEST_ORDER.id, initialTasks);
      assert.strictEqual(saveRes.success, true);

      // Step 2: Transition to PENDING_PARTS
      const pauseRes = await updateWorkshopOrderStatusAction(BASE_TEST_ORDER.id, 'PENDING_PARTS');
      assert.strictEqual(pauseRes.success, true);

      // Verify task 1 remains completed
      let ordersRes = await fetchWorkshopOrdersAction();
      let order = ordersRes.data?.find((o) => o.id === BASE_TEST_ORDER.id);
      assert.ok(order);
      assert.strictEqual(order.status, 'PENDING_PARTS');
      assert.strictEqual(order.laborTasks?.[0].completed, true);
      assert.strictEqual(order.laborTasks?.[1].completed, false);

      // Step 3: Resume to IN PROGRESS
      const resumeRes = await updateWorkshopOrderStatusAction(BASE_TEST_ORDER.id, 'IN PROGRESS');
      assert.strictEqual(resumeRes.success, true);

      // Verify task 1 is still completed
      ordersRes = await fetchWorkshopOrdersAction();
      order = ordersRes.data?.find((o) => o.id === BASE_TEST_ORDER.id);
      assert.ok(order);
      assert.strictEqual(order.status, 'IN PROGRESS');
      assert.strictEqual(order.laborTasks?.[0].completed, true);
      assert.strictEqual(order.laborTasks?.[1].completed, false);
    });
  });
});
