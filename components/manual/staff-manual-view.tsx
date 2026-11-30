"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import type { RoleManualData } from "@/lib/manual/types";
import {
  MANUAL_CASHIER,
  MANUAL_MECHANIC,
  MANUAL_INVENTORY,
} from "@/lib/manual/manual-data";
import { RoleManualView } from "./role-manual-view";
import { usePunchStore } from "@/lib/store/punch-store";

function resolveStaffManualData(
  searchRole: string | null,
  storeRole: string | undefined
): RoleManualData {
  const normalizedSearch = searchRole?.toLowerCase();
  if (normalizedSearch === "cashier") return MANUAL_CASHIER;
  if (normalizedSearch === "mechanic") return MANUAL_MECHANIC;
  if (normalizedSearch === "inventory" || normalizedSearch === "inventory_clerk") {
    return MANUAL_INVENTORY;
  }

  const normalizedStore = storeRole?.toLowerCase();
  if (normalizedStore === "cashier") return MANUAL_CASHIER;
  if (normalizedStore === "mechanic") return MANUAL_MECHANIC;
  if (normalizedStore === "inventory_clerk" || normalizedStore === "inventory") {
    return MANUAL_INVENTORY;
  }

  return MANUAL_INVENTORY;
}

export function StaffManualView() {
  const searchParams = useSearchParams();
  const searchRole = searchParams.get("role");
  const { currentStaffRole } = usePunchStore();

  const currentManualData = resolveStaffManualData(searchRole, currentStaffRole);

  return (
    <div className="w-full">
      <RoleManualView
        data={currentManualData}
        showTitleBlock={false}
        showOnboarding={false}
      />
    </div>
  );
}
