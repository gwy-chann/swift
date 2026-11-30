import React from "react";
import { MANUAL_MECHANIC } from "@/lib/manual/manual-data";
import { RoleManualView } from "@/components/manual/role-manual-view";

export const metadata = {
  title: "Mechanic & Technician User Manual | SWIFT",
  description: "Dedicated operational manual and cheat-sheet for workshop mechanics.",
};

export default function MechanicManualPage() {
  return <RoleManualView data={MANUAL_MECHANIC} />;
}
