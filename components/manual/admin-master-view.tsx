"use client";

import React from "react";
import { MANUAL_ADMIN } from "@/lib/manual/manual-data";
import { RoleManualView } from "./role-manual-view";

export function AdminMasterView() {
  return (
    <div className="w-full">
      <RoleManualView
        data={MANUAL_ADMIN}
        showTitleBlock={false}
        showOnboarding={false}
      />
    </div>
  );
}
