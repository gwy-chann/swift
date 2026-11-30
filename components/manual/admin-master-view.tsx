"use client";

import React, { useState, useMemo } from "react";
import type { RoleManualData } from "@/lib/manual/types";
import {
  MANUAL_ADMIN,
  MANUAL_CASHIER,
  MANUAL_MECHANIC,
  MANUAL_INVENTORY,
} from "@/lib/manual/manual-data";
import { RoleManualView } from "./role-manual-view";
import {
  ShieldCheck,
  ShoppingCart,
  Wrench,
  Boxes,
  Layers,
} from "lucide-react";

type AdminManualTab = "admin" | "cashier" | "mechanic" | "inventory" | "all";

export function AdminMasterView() {
  const [activeTab, setActiveTab] = useState<AdminManualTab>("admin");

  const unifiedManualData: RoleManualData = useMemo(() => {
    const allProcedures = [
      ...MANUAL_ADMIN.procedures.map((p) => ({ ...p, roleOrigin: "Admin Governance" })),
      ...MANUAL_CASHIER.procedures.map((p) => ({ ...p, roleOrigin: "Cashier" })),
      ...MANUAL_MECHANIC.procedures.map((p) => ({ ...p, roleOrigin: "Mechanic" })),
      ...MANUAL_INVENTORY.procedures.map((p) => ({ ...p, roleOrigin: "Inventory Clerk" })),
    ];

    return {
      role: "admin",
      title: "Unified Cross-Role Manual Directory",
      roleBadge: "All Departments",
      roleMission:
        "Search and inspect standard operating procedures across Admin Governance, Cashier, Mechanic, and Inventory Clerk operational manuals.",
      quickstartSummary:
        "Master directory consolidating all store floor and administrative procedures.",
      cheatSheetTitle: "SWIFT Master Operations Cheat-Sheet",
      onboardingTasks: [],
      procedures: allProcedures,
      faqs: [
        ...MANUAL_ADMIN.faqs,
        ...MANUAL_CASHIER.faqs,
        ...MANUAL_MECHANIC.faqs,
        ...MANUAL_INVENTORY.faqs,
      ],
      cheatSheetSections: MANUAL_ADMIN.cheatSheetSections,
    };
  }, []);

  const tabsNavigation = (
    <div
      className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
      role="tablist"
      aria-label="Role Manual Tabs"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "admin"}
        onClick={() => setActiveTab("admin")}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          activeTab === "admin"
            ? "bg-primary text-white shadow-xs"
            : "bg-bg-base hover:bg-bg-hover text-text-secondary border border-border-subtle"
        }`}
      >
        <ShieldCheck className="w-4 h-4" />
        <span>Admin Governance</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "cashier"}
        onClick={() => setActiveTab("cashier")}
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
        onClick={() => setActiveTab("mechanic")}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          activeTab === "mechanic"
            ? "bg-primary text-white shadow-xs"
            : "bg-bg-base hover:bg-bg-hover text-text-secondary border border-border-subtle"
        }`}
      >
        <Wrench className="w-4 h-4" />
        <span>Mechanic Manual</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "inventory"}
        onClick={() => setActiveTab("inventory")}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          activeTab === "inventory"
            ? "bg-primary text-white shadow-xs"
            : "bg-bg-base hover:bg-bg-hover text-text-secondary border border-border-subtle"
        }`}
      >
        <Boxes className="w-4 h-4" />
        <span>Inventory Clerk</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "all"}
        onClick={() => setActiveTab("all")}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          activeTab === "all"
            ? "bg-primary text-white shadow-xs"
            : "bg-bg-base hover:bg-bg-hover text-text-secondary border border-border-subtle"
        }`}
      >
        <Layers className="w-4 h-4" />
        <span>All Unified</span>
      </button>
    </div>
  );

  function getActiveData(): RoleManualData {
    switch (activeTab) {
      case "cashier":
        return MANUAL_CASHIER;
      case "mechanic":
        return MANUAL_MECHANIC;
      case "inventory":
        return MANUAL_INVENTORY;
      case "all":
        return unifiedManualData;
      case "admin":
      default:
        return MANUAL_ADMIN;
    }
  }

  return (
    <div className="w-full">
      <RoleManualView
        key={activeTab}
        data={getActiveData()}
        tabs={tabsNavigation}
        showTitleBlock={false}
        showOnboarding={false}
      />
    </div>
  );
}
