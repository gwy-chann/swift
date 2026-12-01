'use client';

import React, { useState, useTransition, useMemo } from 'react';
import { AlertCircle } from 'lucide-react';
import type { WorkOrderLaborTask } from '@/lib/types/workshop';
import type {
  AdminMotorRepairItem,
  RepairsDashboardKpiSummary,
  RepairsFilterState,
} from '@/lib/repairs/repairs-contracts';
import {
  filterAdminRepairs,
  computeRepairsKpiSummary,
  deriveStageBadge,
} from '@/lib/repairs/repairs-utils';
import { RepairsKpiSummary } from './repairs-kpi-summary';
import { RepairsFilterBar } from './repairs-filter-bar';
import { RepairMotorCard } from './repair-motor-card';
import { RepairsTable } from './repairs-table';
import { RepairInspectionDrawer } from './repair-inspection-drawer';
import { useExecutiveRealtime } from '@/lib/analytics/use-executive-realtime';

interface AdminRepairsClientProps {
  initialItems: AdminMotorRepairItem[];
  initialSummary: RepairsDashboardKpiSummary;
  availableMechanics: { id: string; name: string; status: string }[];
  baysList: { id: string; name: string }[];
  onRefresh: () => Promise<{
    items: AdminMotorRepairItem[];
    summary: RepairsDashboardKpiSummary;
    mechanics?: { id: string; name: string; status: string }[];
    bays?: { id: string; name: string }[];
  } | null>;
  onFetchOnShiftMechanics?: () => Promise<{ id: string; name: string; status: string }[]>;
  onReassignMechanic: (
    workOrderId: string,
    orderNumber: string,
    mechanicId: string | null,
    mechanicName: string | null,
    bayId?: string | null,
    bayName?: string | null,
    reason?: string
  ) => Promise<boolean>;
}

export function AdminRepairsClient({
  initialItems,
  initialSummary,
  availableMechanics,
  baysList,
  onRefresh,
  onFetchOnShiftMechanics,
  onReassignMechanic,
}: Readonly<AdminRepairsClientProps>) {
  const [items, setItems] = useState<AdminMotorRepairItem[]>(initialItems);
  const [summary, setSummary] = useState<RepairsDashboardKpiSummary>(initialSummary);
  const [liveMechanics, setLiveMechanics] = useState<{ id: string; name: string; status: string }[]>(availableMechanics);
  const [liveBays, setLiveBays] = useState<{ id: string; name: string }[]>(baysList);
  const [selectedItem, setSelectedItem] = useState<AdminMotorRepairItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [isPending, startTransition] = useTransition();

  // Real-time synchronization subscription on Supabase (SIAA-123)
  useExecutiveRealtime({
    enabled: true,
    onWorkOrderChange: (payload) => {
      setItems((prev) => {
        const matchingIndex = prev.findIndex(
          (i) => i.id === payload.id || (payload.order_number && i.orderNumber === payload.order_number)
        );

        if (matchingIndex === -1) {
          void onRefresh().then((refreshed) => {
            if (refreshed) {
              setItems(refreshed.items);
              setSummary(refreshed.summary);
            }
          });
          return prev;
        }

        const current = prev[matchingIndex];
        const nextStatus = (payload.status as AdminMotorRepairItem['status']) || current.status;
        const nextMechanicId = payload.mechanic_id !== undefined ? (payload.mechanic_id ?? null) : current.mechanicId;
        const nextMechanicName =
          (payload.mechanic_name as string) ??
          (payload.mechanic_id
            ? (liveMechanics.find((m) => m.id === payload.mechanic_id)?.name ?? current.mechanicName)
            : current.mechanicName);

        const hasBayPayload = payload.bay_id !== undefined;
        const nextBayId = hasBayPayload ? (payload.bay_id ?? null) : current.bayId;
        let nextBayName = current.bayName;
        if (hasBayPayload) {
          if (typeof payload.bay_name === 'string' && payload.bay_name.length > 0) {
            nextBayName = payload.bay_name;
          } else if (nextBayId) {
            nextBayName = liveBays.find((b) => b.id === nextBayId)?.name ?? current.bayName;
          } else {
            nextBayName = 'Unassigned Bay';
          }
        }

        const rawTasks = payload.labor_tasks ?? payload.laborTasks;
        const nextLaborTasks = Array.isArray(rawTasks)
          ? (rawTasks as WorkOrderLaborTask[])
          : current.laborTasks;
        const nextNotes =
          payload.notes !== undefined ? (payload.notes as string | null) : current.notes;

        const updatedItem: AdminMotorRepairItem = {
          ...current,
          mechanicId: nextMechanicId,
          mechanicName: nextMechanicName,
          bayId: nextBayId,
          bayName: nextBayName,
          status: nextStatus,
          stageBadge: deriveStageBadge(nextStatus),
          startedAt: (payload.started_at as string) ?? current.startedAt,
          completedAt: (payload.completed_at as string) ?? current.completedAt,
          notes: nextNotes,
          laborTasks: nextLaborTasks,
          updatedAt: (payload.updated_at as string) ?? new Date().toISOString(),
        };

        const updatedItems = [...prev];
        updatedItems[matchingIndex] = updatedItem;

        // Synchronously update summary KPI counts including bay utilization
        setSummary(computeRepairsKpiSummary(updatedItems, liveBays.length || 4));

        setSelectedItem((prevSelected) =>
          prevSelected &&
          (prevSelected.id === updatedItem.id || prevSelected.orderNumber === updatedItem.orderNumber)
            ? updatedItem
            : prevSelected
        );

        return updatedItems;
      });
    },
  });

  const [filters, setFilters] = useState<RepairsFilterState>({
    searchQuery: '',
    statusFilter: 'ALL',
    mechanicFilter: 'ALL',
    bayFilter: 'ALL',
    viewMode: 'grid',
  });

  const mechanicsList = useMemo(() => {
    const names = new Set<string>();
    items.forEach((item) => {
      if (item.mechanicName) names.add(item.mechanicName);
    });
    liveMechanics.forEach((m) => names.add(m.name));
    return Array.from(names);
  }, [items, liveMechanics]);

  const filteredItems = useMemo(() => {
    return filterAdminRepairs(items, filters);
  }, [items, filters]);

  function handleFilterChange(updated: Partial<RepairsFilterState>) {
    setFilters((prev) => ({ ...prev, ...updated }));
  }

  function handleOpenDrawer(item: AdminMotorRepairItem) {
    setSelectedItem(item);
    setIsDrawerOpen(true);
    if (onFetchOnShiftMechanics) {
      void onFetchOnShiftMechanics().then((mechs) => {
        if (mechs) setLiveMechanics(mechs);
      });
    }
  }

  function handleCloseDrawer() {
    setIsDrawerOpen(false);
  }

  function handleManualRefresh() {
    startTransition(async () => {
      const refreshed = await onRefresh();
      if (refreshed) {
        setItems(refreshed.items);
        setSummary(refreshed.summary);
        if (refreshed.mechanics) {
          setLiveMechanics(refreshed.mechanics);
        }
        if (refreshed.bays && refreshed.bays.length > 0) {
          setLiveBays(refreshed.bays);
        }
        if (selectedItem) {
          const updatedSelected = refreshed.items.find((i) => i.id === selectedItem.id);
          if (updatedSelected) {
            setSelectedItem(updatedSelected);
          }
        }
      }
    });
  }

  async function handleReassign(
    workOrderId: string,
    orderNumber: string,
    mechanicId: string | null,
    mechanicName: string | null,
    bayId?: string | null,
    bayName?: string | null,
    reason?: string
  ): Promise<boolean> {
    const success = await onReassignMechanic(
      workOrderId,
      orderNumber,
      mechanicId,
      mechanicName,
      bayId,
      bayName,
      reason
    );

    if (success) {
      const hasMechanicUpdate = Boolean(mechanicId && mechanicName);
      const hasBayUpdate = bayId !== undefined;
      let resolvedBayName: string | undefined;
      if (hasBayUpdate) {
        if (bayId) {
          resolvedBayName = bayName || liveBays.find((b) => b.id === bayId)?.name || 'Assigned Bay';
        } else {
          resolvedBayName = 'Unassigned Bay';
        }
      }

      setItems((prev) => {
        const nextItems = prev.map((item) => {
          if (item.id !== workOrderId && item.orderNumber !== orderNumber) {
            return item;
          }
          return {
            ...item,
            ...(hasMechanicUpdate ? { mechanicId, mechanicName: mechanicName ?? undefined } : {}),
            ...(hasBayUpdate ? { bayId: bayId ?? null, bayName: resolvedBayName } : {}),
          };
        });
        setSummary(computeRepairsKpiSummary(nextItems, liveBays.length || 4));
        return nextItems;
      });

      if (selectedItem && (selectedItem.id === workOrderId || selectedItem.orderNumber === orderNumber)) {
        setSelectedItem((prev) =>
          prev
            ? {
                ...prev,
                ...(hasMechanicUpdate ? { mechanicId, mechanicName: mechanicName ?? undefined } : {}),
                ...(hasBayUpdate ? { bayId: bayId ?? null, bayName: resolvedBayName } : {}),
              }
            : null
        );
      }
    }

    return success;
  }

  function renderMainContent() {
    if (filters.viewMode === 'table') {
      return <RepairsTable items={filteredItems} onSelect={handleOpenDrawer} />;
    }

    if (filteredItems.length === 0) {
      return (
        <div className="bg-bg-surface border border-border-subtle rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-border-subtle/50 text-text-muted flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="text-sm font-bold text-text-primary">No Matching Workshop Repairs</div>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            There are currently no active customer motorcycles matching your selected filter criteria.
          </p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredItems.map((item) => (
          <RepairMotorCard key={item.id} item={item} onSelect={handleOpenDrawer} />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Multi-Axis Filter Bar */}
      <RepairsFilterBar
        filters={filters}
        onFilterChange={handleFilterChange}
        mechanicsList={mechanicsList}
        baysList={liveBays}
        totalResults={filteredItems.length}
        onRefresh={handleManualRefresh}
        isRefreshing={isPending}
      />

      {/* KPI Cards Summary */}
      <RepairsKpiSummary summary={summary} />

      {/* Main View: Grid vs Table */}
      {renderMainContent()}

      {/* Slide-over Inspection Drawer */}
      <RepairInspectionDrawer
        key={selectedItem?.id ?? 'closed'}
        item={selectedItem}
        isOpen={isDrawerOpen}
        onClose={handleCloseDrawer}
        availableMechanics={liveMechanics}
        onReassignMechanic={handleReassign}
      />
    </div>
  );
}
