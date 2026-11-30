import React from "react";
import { MANUAL_INVENTORY } from "@/lib/manual/manual-data";
import { RoleManualView } from "@/components/manual/role-manual-view";

export const metadata = {
  title: "Inventory Clerk User Manual | SWIFT",
  description: "Dedicated operational manual and cheat-sheet for stockroom inventory clerks.",
};

export default function InventoryManualPage() {
  return <RoleManualView data={MANUAL_INVENTORY} />;
}
