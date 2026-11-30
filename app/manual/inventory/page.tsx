import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MANUAL_INVENTORY } from "@/lib/manual/manual-data";
import { RoleManualView } from "@/components/manual/role-manual-view";

export const metadata = {
  title: "Inventory Clerk User Manual | SWIFT",
  description: "Dedicated operational manual and cheat-sheet for stockroom inventory clerks.",
};

export default async function InventoryManualPage() {
  const cookieStore = await cookies();
  const sessionRole = cookieStore.get("swift-session-role")?.value;
  const staffRole = cookieStore.get("swift-session-staff-role")?.value;

  if (sessionRole === "staff" || staffRole) {
    redirect("/staff/manual?role=inventory");
  }

  return <RoleManualView data={MANUAL_INVENTORY} />;
}
