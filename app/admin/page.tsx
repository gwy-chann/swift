import React from "react";
import { AdminDashboardClient } from "./admin-dashboard-client";
import {
  getExecutiveKpisAction,
  getRevenueTrendAction,
} from "@/lib/analytics/actions";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [kpis, trend] = await Promise.all([
    getExecutiveKpisAction(),
    getRevenueTrendAction(),
  ]);

  return (
    <AdminDashboardClient
      initialKpis={kpis}
      initialRevenueTrend={trend}
    />
  );
}
