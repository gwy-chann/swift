"use client";

import React from "react";
import { MANUAL_CASHIER } from "@/lib/manual/manual-data";
import { RoleManualView } from "./role-manual-view";

export function StaffManualView() {
  return (
    <div className="w-full">
      <RoleManualView
        data={MANUAL_CASHIER}
        showTitleBlock={false}
        showOnboarding={false}
      />
    </div>
  );
}
