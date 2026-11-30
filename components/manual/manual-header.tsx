"use client";

import React from "react";
import type { RoleManualData } from "@/lib/manual/types";
import {
  Printer,
  Search,
  X,
  ShoppingCart,
  Wrench,
  Boxes,
  ShieldCheck,
  BookOpen,
} from "lucide-react";

interface ManualHeaderProps {
  data: RoleManualData;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onPrint?: () => void;
  showRoleBadge?: boolean;
  showTitleBlock?: boolean;
  tabs?: React.ReactNode;
}

export function ManualHeader({
  data,
  searchQuery,
  onSearchChange,
  onPrint,
  showRoleBadge = true,
  showTitleBlock = true,
  tabs,
}: Readonly<ManualHeaderProps>) {
  function getRoleIcon(role: string) {
    switch (role) {
      case "cashier":
        return <ShoppingCart className="w-6 h-6 text-primary" />;
      case "mechanic":
        return <Wrench className="w-6 h-6 text-accent" />;
      case "inventory":
        return <Boxes className="w-6 h-6 text-info" />;
      case "admin":
        return <ShieldCheck className="w-6 h-6 text-success" />;
      default:
        return <BookOpen className="w-6 h-6 text-primary" />;
    }
  }

  function handlePrint() {
    if (onPrint) {
      onPrint();
    } else if (typeof window !== "undefined") {
      window.print();
    }
  }

  return (
    <header className="bg-bg-surface border-b border-border p-4 sm:p-6 mb-6 rounded-xl shadow-xs print:hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Title, Badge & Mission (Hidden when showTitleBlock is false) */}
        {showTitleBlock && (
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-bg-base border border-border shrink-0">
                {getRoleIcon(data.role)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
                    {data.title}
                  </h1>
                  {showRoleBadge && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-light text-primary border border-primary-border">
                      {data.roleBadge}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-text-secondary font-medium mt-0.5">
                  {data.roleMission}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Action Controls: Search & Print */}
        <div className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-3 ${!showTitleBlock ? "w-full" : "shrink-0"}`}>
          {/* Live Search Input */}
          <div className={`relative ${!showTitleBlock ? "flex-1 w-full" : "min-w-[240px] sm:w-64"}`}>
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search guides (e.g. change money, repair job, barcode, shelf location)..."
              aria-label="Search procedures in manual"
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-bg-base border border-border text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search input"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-bg-hover text-text-muted hover:text-text-primary"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Print Role Cheat-Sheet Button */}
          <button
            type="button"
            onClick={handlePrint}
            data-testid="print-cheat-sheet-btn"
            className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Print Quick-Reference Guide</span>
          </button>
        </div>
      </div>

      {/* Optional Tabs Bar */}
      {tabs && (
        <div className="pt-4 mt-4 border-t border-border">
          {tabs}
        </div>
      )}
    </header>
  );
}
