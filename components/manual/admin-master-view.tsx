"use client";

import React, { useState } from "react";
import type { RoleManualData } from "@/lib/manual/types";
import { searchManualProcedures } from "@/lib/manual/types";
import {
  MANUAL_ADMIN,
  MANUAL_CASHIER,
  MANUAL_MECHANIC,
  MANUAL_INVENTORY,
} from "@/lib/manual/manual-data";
import { RoleManualView } from "./role-manual-view";
import { ProcedureCard } from "./procedure-card";
import { PrintableCheatSheet } from "./printable-cheat-sheet";
import {
  ShieldCheck,
  ShoppingCart,
  Wrench,
  Boxes,
  Layers,
  Search,
  Printer,
  X,
  SearchX,
} from "lucide-react";

type AdminManualTab = "admin" | "cashier" | "mechanic" | "inventory" | "all";

export function AdminMasterView() {
  const [activeTab, setActiveTab] = useState<AdminManualTab>("admin");
  const [unifiedSearch, setUnifiedSearch] = useState("");

  const allProcedures = [
    ...MANUAL_ADMIN.procedures.map((p) => ({ ...p, roleOrigin: "Admin Governance" })),
    ...MANUAL_CASHIER.procedures.map((p) => ({ ...p, roleOrigin: "Cashier" })),
    ...MANUAL_MECHANIC.procedures.map((p) => ({ ...p, roleOrigin: "Mechanic" })),
    ...MANUAL_INVENTORY.procedures.map((p) => ({ ...p, roleOrigin: "Inventory Clerk" })),
  ];

  const filteredUnifiedProcedures = searchManualProcedures(allProcedures, unifiedSearch);

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  function renderActiveContent() {
    switch (activeTab) {
      case "cashier":
        return <RoleManualView data={MANUAL_CASHIER} />;
      case "mechanic":
        return <RoleManualView data={MANUAL_MECHANIC} />;
      case "inventory":
        return <RoleManualView data={MANUAL_INVENTORY} />;
      case "all":
        return (
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 print:hidden">
            {/* Unified Search Header */}
            <div className="bg-bg-surface border border-border p-5 rounded-xl mb-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black text-text-primary">
                    Unified Cross-Role Manual Search
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Search all standard operating procedures across Admin, Cashier, Mechanic, and Inventory roles.
                  </p>
                </div>

                <div className="relative min-w-[260px]">
                  <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={unifiedSearch}
                    onChange={(e) => setUnifiedSearch(e.target.value)}
                    placeholder="Search across all roles..."
                    className="w-full pl-9 pr-8 py-2 rounded-lg bg-bg-base border border-border text-xs sm:text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  {unifiedSearch && (
                    <button
                      type="button"
                      onClick={() => setUnifiedSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-bg-hover text-text-muted"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Results Grid */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
                  Matching Procedures ({filteredUnifiedProcedures.length})
                </span>
                {unifiedSearch && (
                  <span className="text-xs text-text-muted">
                    Filtered by &quot;{unifiedSearch}&quot;
                  </span>
                )}
              </div>

              {filteredUnifiedProcedures.length > 0 ? (
                <div className="grid grid-cols-1 gap-4">
                  {filteredUnifiedProcedures.map((proc) => (
                    <div key={proc.id} className="relative">
                      <div className="mb-1">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-bg-base border border-border text-text-secondary uppercase tracking-wider">
                          {(proc as unknown as { roleOrigin?: string }).roleOrigin}
                        </span>
                      </div>
                      <ProcedureCard procedure={proc} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center bg-bg-surface border border-border rounded-xl space-y-2">
                  <SearchX className="w-8 h-8 text-text-muted mx-auto" />
                  <p className="text-sm font-bold text-text-primary">
                    No cross-role procedures match &quot;{unifiedSearch}&quot;
                  </p>
                  <button
                    type="button"
                    onClick={() => setUnifiedSearch("")}
                    className="text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    Clear Search Filter
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      case "admin":
      default:
        return <RoleManualView data={MANUAL_ADMIN} />;
    }
  }

  function getActiveDataForPrint(): RoleManualData {
    switch (activeTab) {
      case "cashier":
        return MANUAL_CASHIER;
      case "mechanic":
        return MANUAL_MECHANIC;
      case "inventory":
        return MANUAL_INVENTORY;
      case "admin":
      case "all":
      default:
        return MANUAL_ADMIN;
    }
  }

  return (
    <div className="min-h-screen bg-bg-base">
      {/* Master Hub Navigation Bar */}
      <div className="bg-bg-surface border-b border-border sticky top-16 z-10 shadow-xs print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Tabs Selector */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0" role="tablist">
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

          {/* Quick Print Cheat-Sheet Trigger */}
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-base hover:bg-bg-hover text-text-primary border border-border text-xs font-bold transition-colors cursor-pointer self-end md:self-auto shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-text-muted" />
            <span>Print Current Cheat-Sheet</span>
          </button>
        </div>
      </div>

      {/* Main Tab Content */}
      <main className="w-full">
        {renderActiveContent()}
      </main>

      {/* Hidden Print Container */}
      <PrintableCheatSheet data={getActiveDataForPrint()} />
    </div>
  );
}
