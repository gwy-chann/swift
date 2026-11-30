"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import type { RoleManualData } from "@/lib/manual/types";
import {
  MANUAL_CASHIER,
  MANUAL_MECHANIC,
  MANUAL_INVENTORY,
} from "@/lib/manual/manual-data";
import { RoleManualView } from "./role-manual-view";
import { usePunchStore } from "@/lib/store/punch-store";
import { ShoppingCart, Wrench, Boxes } from "lucide-react";

type StaffManualTab = "cashier" | "mechanic" | "inventory";

function getInitialTab(searchRole: string | null, storeRole: string | undefined): StaffManualTab {
  const normalizedSearch = searchRole?.toLowerCase();
  if (normalizedSearch === "cashier") return "cashier";
  if (normalizedSearch === "mechanic") return "mechanic";
  if (normalizedSearch === "inventory" || normalizedSearch === "inventory_clerk") return "inventory";

  const normalizedStore = storeRole?.toLowerCase();
  if (normalizedStore === "cashier") return "cashier";
  if (normalizedStore === "mechanic") return "mechanic";
  if (normalizedStore === "inventory_clerk" || normalizedStore === "inventory") return "inventory";

  return "inventory";
}

export function StaffManualView() {
  const searchParams = useSearchParams();
  const searchRole = searchParams.get("role");
  const { currentStaffRole } = usePunchStore();

  const [userSelectedTab, setUserSelectedTab] = useState<StaffManualTab | null>(null);

  const defaultTab = getInitialTab(searchRole, currentStaffRole);
  const activeTab = userSelectedTab ?? defaultTab;

  let currentManualData: RoleManualData = MANUAL_INVENTORY;
  if (activeTab === "cashier") {
    currentManualData = MANUAL_CASHIER;
  } else if (activeTab === "mechanic") {
    currentManualData = MANUAL_MECHANIC;
  }

  const tabsNavigation = (
    <div
      className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
      role="tablist"
      aria-label="Staff Role Manual Tabs"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "inventory"}
        onClick={() => setUserSelectedTab("inventory")}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          activeTab === "inventory"
            ? "bg-info text-white shadow-xs"
            : "bg-bg-base hover:bg-bg-hover text-text-secondary border border-border-subtle"
        }`}
      >
        <Boxes className="w-4 h-4" />
        <span>Inventory Clerk</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "cashier"}
        onClick={() => setUserSelectedTab("cashier")}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          activeTab === "cashier"
            ? "bg-primary text-white shadow-xs"
            : "bg-bg-base hover:bg-bg-hover text-text-secondary border border-border-subtle"
        }`}
      >
        <ShoppingCart className="w-4 h-4" />
        <span>Cashier Manual</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "mechanic"}
        onClick={() => setUserSelectedTab("mechanic")}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          activeTab === "mechanic"
            ? "bg-accent text-white shadow-xs"
            : "bg-bg-base hover:bg-bg-hover text-text-secondary border border-border-subtle"
        }`}
      >
        <Wrench className="w-4 h-4" />
        <span>Mechanic Manual</span>
      </button>
    </div>
  );

  return (
    <div className="w-full">
      <RoleManualView
        key={activeTab}
        data={currentManualData}
        tabs={tabsNavigation}
      />
    </div>
  );
}
