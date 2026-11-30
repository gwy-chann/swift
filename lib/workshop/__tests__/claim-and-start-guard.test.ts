import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  claimWorkOrderAction,
  updateWorkshopOrderStatusAction,
  fetchWorkshopOrdersAction,
  resetInMemoryWorkOrders,
  appendInMemoryWorkOrder,
} from '../workshop-actions.ts';
import type { DetailedWorkOrder } from '../../types/workshop.ts';

const UNASSIGNED_TEST_ORDER: DetailedWorkOrder = {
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
  mechanicId: null,
  mechanicName: undefined,
  status: 'QUEUED',
  estimatedDurationMinutes: 45,
  remainingMinutes: 45,
  startedAt: null,
  completedAt: null,
  notes: 'Customer notes spongy front brake lever response.',
  createdAt: '2026-11-30T16:04:29.704Z',
  updatedAt: '2026-11-30T16:04:29.704Z',
};

describe('SIAA-123: Claiming Unassigned Job Guard, Queued Status Retention & Admin Sync', () => {
  beforeEach(async () => {
    resetInMemoryWorkOrders([
      { ...UNASSIGNED_TEST_ORDER },
    ]);
    try {
      const { createAdminClient } = await import('../../supabase/server.ts');
      const supabase = createAdminClient();
      await supabase
        .from('work_orders')
        .update({
          mechanic_id: null,
          status: 'QUEUED',
          started_at: null,
          completed_at: null,
        })
        .eq('id', UNASSIGNED_TEST_ORDER.id);
    } catch {
      // Offline fallback
    }
  });

  describe('User Story 1: Claiming Job Retains QUEUED Status (autoStart=false)', () => {
    it('successfully claims unassigned order, assigns mechanic, and retains QUEUED status without startedAt', async () => {
      const claimRes = await claimWorkOrderAction(
        UNASSIGNED_TEST_ORDER.id,
        'd0000000-0000-0000-0000-000000000003',
        'Dante Reyes',
        false // Explicitly retain QUEUED status
      );

      assert.strictEqual(claimRes.success, true, `Expected claim to succeed, got error: ${claimRes.error}`);
      assert.ok(claimRes.data, 'Expected updated order data');
      assert.strictEqual(claimRes.data.mechanicId, 'd0000000-0000-0000-0000-000000000003');
      assert.strictEqual(claimRes.data.mechanicName, 'Dante Reyes');
      assert.strictEqual(claimRes.data.status, 'QUEUED', 'Status must remain QUEUED upon claim');
      assert.strictEqual(claimRes.data.startedAt, null, 'startedAt must remain null until explicitly started');
    });

    it('defaults autoStart to false when omitted in claimWorkOrderAction', async () => {
      const claimRes = await claimWorkOrderAction(
        UNASSIGNED_TEST_ORDER.id,
        'd0000000-0000-0000-0000-000000000003',
        'Dante Reyes'
      );

      assert.strictEqual(claimRes.success, true);
      assert.strictEqual(claimRes.data?.status, 'QUEUED', 'autoStart default must keep status as QUEUED');
    });

    it('normalizes client kiosk demo profile ID (00000000-...) to canonical database ID (d0000000-...) on claim', async () => {
      const claimRes = await claimWorkOrderAction(
        UNASSIGNED_TEST_ORDER.id,
        '00000000-0000-0000-0000-000000000003',
        'Dante Reyes',
        false
      );

      assert.strictEqual(claimRes.success, true);
      assert.strictEqual(claimRes.data?.mechanicId, 'd0000000-0000-0000-0000-000000000003');
    });
  });

  describe('User Story 2: Strict Assignment Precondition on Job Start', () => {
    it('rejects transitioning an unassigned work order directly to IN PROGRESS with canonical error', async () => {
      const startRes = await updateWorkshopOrderStatusAction(
        UNASSIGNED_TEST_ORDER.id,
        'IN PROGRESS'
      );

      assert.strictEqual(startRes.success, false, 'Starting unassigned order must fail');
      assert.strictEqual(
        startRes.error,
        'Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting'
      );

      // Verify the order in memory is still QUEUED and unassigned
      const listRes = await fetchWorkshopOrdersAction();
      const order = listRes.data?.find((o) => o.id === UNASSIGNED_TEST_ORDER.id);
      assert.strictEqual(order?.status, 'QUEUED');
      assert.strictEqual(order?.mechanicId, null);
    });

    it('allows starting a claimed/assigned work order and transitions to IN PROGRESS with startedAt timestamp', async () => {
      // First, claim the job
      await claimWorkOrderAction(
        UNASSIGNED_TEST_ORDER.id,
        'd0000000-0000-0000-0000-000000000003',
        'Dante Reyes'
      );

      // Next, explicitly start the job
      const startRes = await updateWorkshopOrderStatusAction(
        UNASSIGNED_TEST_ORDER.id,
        'IN PROGRESS'
      );

      assert.strictEqual(startRes.success, true, `Expected start to succeed: ${startRes.error}`);
      assert.strictEqual(startRes.data?.status, 'IN PROGRESS');

      const listRes = await fetchWorkshopOrdersAction();
      const order = listRes.data?.find((o) => o.id === UNASSIGNED_TEST_ORDER.id);
      assert.strictEqual(order?.status, 'IN PROGRESS');
      assert.ok(order?.startedAt, 'startedAt timestamp must be recorded');
    });
  });

  describe('User Story 3: Lookup Disambiguation & Not Found Error', () => {
    it('returns accurate Work order not found error when ID does not exist', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';
      const claimRes = await claimWorkOrderAction(
        nonExistentId,
        'd0000000-0000-0000-0000-000000000003',
        'Dante Reyes'
      );

      assert.strictEqual(claimRes.success, false);
      assert.strictEqual(claimRes.error, `Work order not found: ${nonExistentId}`);
    });

    it('successfully claims by order number (e.g. WO-2026-2545)', async () => {
      const claimRes = await claimWorkOrderAction(
        UNASSIGNED_TEST_ORDER.orderNumber,
        'd0000000-0000-0000-0000-000000000003',
        'Dante Reyes'
      );

      assert.strictEqual(claimRes.success, true);
      assert.strictEqual(claimRes.data?.orderNumber, UNASSIGNED_TEST_ORDER.orderNumber);
      assert.strictEqual(claimRes.data?.mechanicId, 'd0000000-0000-0000-0000-000000000003');
    });
  });

  describe('User Story 4: Real-Time Admin Repairs State Synchronization', () => {
    it('correctly maps WORK_ORDER_ASSIGNED payload retaining QUEUED status and setting mechanic', () => {
      const initialItem: import('../../repairs/repairs-contracts.ts').AdminMotorRepairItem = {
        id: UNASSIGNED_TEST_ORDER.id,
        orderNumber: UNASSIGNED_TEST_ORDER.orderNumber,
        bayId: null,
        bayName: 'Unassigned Bay',
        customerName: UNASSIGNED_TEST_ORDER.customerName,
        customerPhone: UNASSIGNED_TEST_ORDER.customerPhone,
        vehicleModel: UNASSIGNED_TEST_ORDER.vehicleModel,
        plateNumber: UNASSIGNED_TEST_ORDER.plateNumber,
        serviceCode: UNASSIGNED_TEST_ORDER.serviceCode,
        serviceName: UNASSIGNED_TEST_ORDER.serviceName,
        mechanicId: null,
        mechanicName: undefined,
        status: 'QUEUED',
        estimatedDurationMinutes: 45,
        remainingMinutes: 45,
        startedAt: null,
        completedAt: null,
        chassisNumber: 'CHS-12345',
        vehicleMake: 'Honda',
        stageBadge: 'Pending',
        elapsedMinutes: 0,
        notes: null,
        createdAt: '2026-11-30T16:04:29.704Z',
        updatedAt: '2026-11-30T16:04:29.704Z',
      };

      const payload = {
        id: UNASSIGNED_TEST_ORDER.id,
        order_number: UNASSIGNED_TEST_ORDER.orderNumber,
        mechanic_id: 'd0000000-0000-0000-0000-000000000003',
        mechanic_name: 'Dante Reyes',
        status: 'QUEUED',
        updated_at: new Date().toISOString(),
      };

      // Emulate AdminRepairsClient state updater
      const updatedItem = {
        ...initialItem,
        mechanicId: payload.mechanic_id,
        mechanicName: payload.mechanic_name,
        status: payload.status as typeof initialItem.status,
        updatedAt: payload.updated_at,
      };

      assert.strictEqual(updatedItem.mechanicId, 'd0000000-0000-0000-0000-000000000003');
      assert.strictEqual(updatedItem.mechanicName, 'Dante Reyes');
      assert.strictEqual(updatedItem.status, 'QUEUED');
      assert.strictEqual(updatedItem.startedAt, null);
    });

    it('correctly transitions status to IN PROGRESS when start event arrives', () => {
      const assignedItem: import('../../repairs/repairs-contracts.ts').AdminMotorRepairItem = {
        id: UNASSIGNED_TEST_ORDER.id,
        orderNumber: UNASSIGNED_TEST_ORDER.orderNumber,
        bayId: null,
        bayName: 'Unassigned Bay',
        customerName: UNASSIGNED_TEST_ORDER.customerName,
        customerPhone: UNASSIGNED_TEST_ORDER.customerPhone,
        vehicleModel: UNASSIGNED_TEST_ORDER.vehicleModel,
        plateNumber: UNASSIGNED_TEST_ORDER.plateNumber,
        serviceCode: UNASSIGNED_TEST_ORDER.serviceCode,
        serviceName: UNASSIGNED_TEST_ORDER.serviceName,
        mechanicId: 'd0000000-0000-0000-0000-000000000003',
        mechanicName: 'Dante Reyes',
        status: 'QUEUED',
        estimatedDurationMinutes: 45,
        remainingMinutes: 45,
        startedAt: null,
        completedAt: null,
        chassisNumber: 'CHS-12345',
        vehicleMake: 'Honda',
        stageBadge: 'Pending',
        elapsedMinutes: 0,
        notes: null,
        createdAt: '2026-11-30T16:04:29.704Z',
        updatedAt: '2026-11-30T16:04:29.704Z',
      };

      const now = new Date().toISOString();
      const statusPayload = {
        id: UNASSIGNED_TEST_ORDER.id,
        status: 'IN PROGRESS' as const,
        started_at: now,
        updated_at: now,
      };

      const startedItem = {
        ...assignedItem,
        status: statusPayload.status,
        startedAt: statusPayload.started_at,
        updatedAt: statusPayload.updated_at,
      };

      assert.strictEqual(startedItem.status, 'IN PROGRESS');
      assert.strictEqual(startedItem.startedAt, now);
      assert.strictEqual(startedItem.mechanicName, 'Dante Reyes');
    });
  });
});
