import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { resolveManualRouteForRole } from "@/lib/manual/types";
import {
  ShoppingCart,
  Wrench,
  Boxes,
  ShieldCheck,
  ArrowRight,
  BookOpen,
} from "lucide-react";

export const metadata = {
  title: "User Manual Directory | SWIFT",
  description: "Select your role to access your dedicated operational user manual.",
};

export default async function ManualGatewayPage() {
  const cookieStore = await cookies();
  const sessionRole = cookieStore.get("swift-session-role")?.value;
  const staffRole = cookieStore.get("swift-session-staff-role")?.value;
  const isElevated = cookieStore.get("swift_admin_elevated")?.value === "true";

  const effectiveRole = isElevated ? "admin" : sessionRole;
  const targetRoute = resolveManualRouteForRole(effectiveRole, staffRole);

  // If a role is clearly detected from session cookies, redirect directly to that role manual
  if (targetRoute && targetRoute !== "/manual") {
    redirect(targetRoute);
  }

  // Fallback: Display Role Directory Hub
  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-10 font-sans">
      <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
        <div className="inline-flex p-3 rounded-2xl bg-primary-light text-primary border border-primary-border mb-2 shadow-xs">
          <BookOpen className="w-8 h-8" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-text-primary tracking-tight">
          Role-Dedicated User Manual System
        </h1>
        <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
          SWIFT provides tailored, standalone operational manuals for each department. Select your role below to access your focused procedures, quickstarts, and printable cheat-sheets.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Cashier Manual Card */}
        <Link
          href="/manual/cashier"
          className="group p-6 rounded-2xl bg-bg-surface border border-border hover:border-primary/50 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-primary-light text-primary border border-primary-border">
                <ShoppingCart className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-light text-primary border border-primary-border">
                Front Counter
              </span>
            </div>
            <h2 className="text-lg font-bold text-text-primary group-hover:text-primary transition-colors">
              Cashier User Manual
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              Step-by-step counter POS checkout, barcode scanning, shift punch clocking, fast price checks, receipt reprinting, and cash drawer reconciliation.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-primary mt-6 group-hover:translate-x-1 transition-transform">
            <span>Open Cashier Manual</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </Link>

        {/* Mechanic Manual Card */}
        <Link
          href="/manual/mechanic"
          className="group p-6 rounded-2xl bg-bg-surface border border-border hover:border-accent/50 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-accent-light text-accent border border-accent/30">
                <Wrench className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-accent-light text-accent border border-accent/30">
                Workshop Bay
              </span>
            </div>
            <h2 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors">
              Mechanic & Technician Manual
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              Repair work order queue lifecycle, vehicle diagnosis, attaching replacement parts, MotoMatcher brand fitment checking, and stock shelf locator search.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-accent mt-6 group-hover:translate-x-1 transition-transform">
            <span>Open Mechanic Manual</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </Link>

        {/* Inventory Clerk Manual Card */}
        <Link
          href="/manual/inventory"
          className="group p-6 rounded-2xl bg-bg-surface border border-border hover:border-info/50 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-info-light text-info border border-info/30">
                <Boxes className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-info-light text-info border border-info/30">
                Stockroom
              </span>
            </div>
            <h2 className="text-lg font-bold text-text-primary group-hover:text-info transition-colors">
              Inventory Clerk Manual
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              Inbound supplier delivery receiving, parts catalog SKU registration, shelf/bin tagging, low-stock reorder alerts, and cyclical stock count audits.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-info mt-6 group-hover:translate-x-1 transition-transform">
            <span>Open Inventory Manual</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </Link>

        {/* Store Administrator Master Hub Card */}
        <Link
          href="/admin/manual"
          className="group p-6 rounded-2xl bg-bg-surface border border-border hover:border-success/50 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-success-light text-success border border-success/30">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-success-light text-success border border-success/30">
                Executive Hub
              </span>
            </div>
            <h2 className="text-lg font-bold text-text-primary group-hover:text-success transition-colors">
              Master Admin Manual Hub
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              Store administration governance, staff account provisioning & RBAC, attendance logs, workshop labor rate schedules, financial analytics, and complete staff manual directory.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-success mt-6 group-hover:translate-x-1 transition-transform">
            <span>Open Master Admin Hub</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </Link>
      </div>
    </div>
  );
}
