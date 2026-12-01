import React from 'react';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession, evaluateRouteAccess } from '@/lib/auth/session-guards';
import {
  fetchAdminRepairsAction,
  reassignMotorRepairMechanicAction,
} from '@/lib/repairs/repairs-actions';
import {
  fetchOnShiftMechanicsAction,
  fetchServiceBaysAction,
} from '@/lib/workshop/workshop-actions';
import { AdminRepairsClient } from '@/components/admin/repairs/admin-repairs-client';

export const metadata: Metadata = {
  title: 'Workshop Repairs | SWIFT Admin',
  description: 'Live executive dashboard for customer motorcycle repairs, parts inspection, and mechanic dispatch monitoring',
};

export default async function AdminRepairsPage() {
  // Enforce strict Role-Based Access Control (RBAC)
  const session = await getServerSession();
  const decision = evaluateRouteAccess('/admin/repairs', session);

  if (decision.action === 'REDIRECT' && decision.destination) {
    redirect(decision.destination);
  }

  // Load initial workshop repairs feed
  const repairsResult = await fetchAdminRepairsAction();
  const initialItems = repairsResult.data?.items ?? [];
  const initialSummary = repairsResult.data?.summary ?? {
    activeRepairsCount: 0,
    inProgressCount: 0,
    waitingForPartsCount: 0,
    completedTodayCount: 0,
    occupiedBays: 0,
    totalBays: 4,
    bayUtilizationPercent: 0,
  };

  // Load eligible on-shift mechanics & live service bays
  const [mechanicsResult, baysResult] = await Promise.all([
    fetchOnShiftMechanicsAction(),
    fetchServiceBaysAction(),
  ]);
  const availableMechanics = mechanicsResult.success && mechanicsResult.data
    ? mechanicsResult.data.map((m) => ({ id: m.id, name: m.name, status: m.status }))
    : [];

  const baysList = baysResult.success && baysResult.data
    ? baysResult.data.map((b) => ({ id: b.id, name: b.name }))
    : [];

  // Server action bridge for live re-fetching
  async function refreshRepairs() {
    'use server';
    const [res, mechs, bays] = await Promise.all([
      fetchAdminRepairsAction(),
      fetchOnShiftMechanicsAction(),
      fetchServiceBaysAction(),
    ]);
    if (res.success && res.data) {
      return {
        items: res.data.items,
        summary: res.data.summary,
        mechanics: mechs.success && mechs.data
          ? mechs.data.map((m) => ({ id: m.id, name: m.name, status: m.status }))
          : [],
        bays: bays.success && bays.data
          ? bays.data.map((b) => ({ id: b.id, name: b.name }))
          : [],
      };
    }
    return null;
  }

  // Server action bridge for fetching live on-shift mechanics
  async function fetchLiveMechanics() {
    'use server';
    const mechs = await fetchOnShiftMechanicsAction();
    return mechs.success && mechs.data
      ? mechs.data.map((m) => ({ id: m.id, name: m.name, status: m.status }))
      : [];
  }

  // Server action bridge for mechanic and/or service bay assignment
  async function reassignMechanic(
    workOrderId: string,
    orderNumber: string,
    mechanicId: string | null,
    mechanicName: string | null,
    bayId?: string | null,
    bayName?: string | null,
    reason?: string
  ) {
    'use server';
    const res = await reassignMotorRepairMechanicAction({
      workOrderId,
      orderNumber,
      mechanicId,
      mechanicName,
      bayId,
      bayName,
      reason,
    });
    return res.success;
  }

  return (
    <AdminRepairsClient
      initialItems={initialItems}
      initialSummary={initialSummary}
      availableMechanics={availableMechanics}
      baysList={baysList}
      onRefresh={refreshRepairs}
      onFetchOnShiftMechanics={fetchLiveMechanics}
      onReassignMechanic={reassignMechanic}
    />
  );
}
