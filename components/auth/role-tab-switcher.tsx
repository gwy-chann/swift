"use client";

import React from "react";
import { PortalRole } from "@/lib/auth/types";

interface RoleTabSwitcherProps {
  selectedRole: PortalRole;
  onRoleChange: (role: PortalRole) => void;
  disabled?: boolean;
}

/**
 * Role switcher tab bar for toggling between Admin and Staff portals.
 * Fully responsive and supports Light & Dark Mode.
 */
export function RoleTabSwitcher({
  selectedRole,
  onRoleChange,
  disabled = false,
}: Readonly<RoleTabSwitcherProps>) {
  return (
    <div
      role="tablist"
      aria-label="Portal Selection"
      className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-[#0b1120] p-1 mb-6 border border-slate-200/60 dark:border-slate-800 transition-colors"
    >
      <button
        type="button"
        role="tab"
        aria-selected={selectedRole === "admin"}
        aria-controls="admin-portal-panel"
        id="tab-admin"
        disabled={disabled}
        onClick={() => onRoleChange("admin")}
        className={`min-h-[44px] py-2.5 sm:py-2.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 text-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-blue-500 ${
          selectedRole === "admin"
            ? "bg-[#0f172a] text-white dark:bg-slate-800 dark:text-white dark:ring-1 dark:ring-slate-700/80 shadow-sm font-bold"
            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800/50"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        Admin Portal
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={selectedRole === "staff"}
        aria-controls="staff-portal-panel"
        id="tab-staff"
        disabled={disabled}
        onClick={() => onRoleChange("staff")}
        className={`min-h-[44px] py-2.5 sm:py-2.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold rounded-lg transition-all duration-150 text-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-blue-500 ${
          selectedRole === "staff"
            ? "bg-[#0f172a] text-white dark:bg-slate-800 dark:text-white dark:ring-1 dark:ring-slate-700/80 shadow-sm font-bold"
            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800/50"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        Staff Portal
      </button>
    </div>
  );
}
