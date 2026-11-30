import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MANUAL_MECHANIC } from "@/lib/manual/manual-data";
import { RoleManualView } from "@/components/manual/role-manual-view";

export const metadata = {
  title: "Mechanic & Technician Manual | SWIFT",
  description: "Dedicated operational manual and cheat-sheet for workshop mechanics and repair technicians.",
};

export default async function MechanicManualPage() {
  const cookieStore = await cookies();
  const sessionRole = cookieStore.get("swift-session-role")?.value;
  const staffRole = cookieStore.get("swift-session-staff-role")?.value;

  if (sessionRole === "staff" || staffRole) {
    redirect("/staff/manual?role=mechanic");
  }

  return <RoleManualView data={MANUAL_MECHANIC} />;
}
