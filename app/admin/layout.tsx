import React from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminLayoutShell } from "@/components/admin/admin-layout-shell";
import { AiAssistantWidget } from "@/components/ai/ai-assistant-widget";
import { getServerSession, evaluateRouteAccess } from "@/lib/auth/session-guards";
import { resolveAiAssistantVisibility } from "@/lib/ai/auth-guard";

export const metadata: Metadata = {
  title: "SWIFT - Admin Management Portal",
  description: "Executive Management Portal for Inventory, POS, MotoMatcher & Reports",
};

export default async function AdminRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getServerSession();
  if (session.isInactive) {
    redirect("/api/auth/force-logout?notice=inactive");
  }
  const decision = evaluateRouteAccess("/admin", session);
  if (decision.action === "REDIRECT" && decision.destination) {
    redirect(decision.destination);
  }

  const aiVisibility = resolveAiAssistantVisibility({
    isAuthenticated: session.isAuthenticated,
    isInactive: session.isInactive,
    role: session.role,
    staffRole: session.staffRole,
  });

  return (
    <AdminLayoutShell
      sessionUser={{
        id: session.userId,
        name: session.userName,
        role: session.staffRole || session.role || undefined,
      }}
    >
      {children}
      {aiVisibility.visible && <AiAssistantWidget roleScope={aiVisibility.roleScope} />}
    </AdminLayoutShell>
  );
}
