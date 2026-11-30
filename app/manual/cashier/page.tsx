import React from "react";
import { MANUAL_CASHIER } from "@/lib/manual/manual-data";
import { RoleManualView } from "@/components/manual/role-manual-view";

export const metadata = {
  title: "Cashier User Manual | SWIFT",
  description: "Dedicated operational manual and cheat-sheet for front counter cashiers.",
};

export default function CashierManualPage() {
  return <RoleManualView data={MANUAL_CASHIER} />;
}
