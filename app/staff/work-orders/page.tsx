import React from "react";
import { Metadata } from "next";
import {
  fetchWorkshopOrdersAction,
  fetchOnShiftMechanicsAction,
} from "@/lib/workshop/workshop-actions";
import { WorkshopQueueClient } from "@/components/staff/workshop/workshop-queue-client";

export const metadata: Metadata = {
  title: "SWIFT - Dedicated Mechanic Workshop Queue & Jobs",
  description: "Live workshop repair queue, technician job progression, parts inventory check and service bay status.",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function StaffWorkOrdersPage() {
  const [result, mechsResult] = await Promise.all([
    fetchWorkshopOrdersAction(),
    fetchOnShiftMechanicsAction(),
  ]);

  const initialOrders = result.success && result.data ? result.data : [];
  const initialMechanics = mechsResult.success && mechsResult.data ? mechsResult.data : [];

  return (
    <WorkshopQueueClient
      initialOrders={initialOrders}
      availableMechanics={initialMechanics}
    />
  );
}
