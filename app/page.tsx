import React from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { getServerSession, evaluateRouteAccess } from "@/lib/auth/session-guards";

export const metadata: Metadata = {
  title: "SWIFT - Authentication Hub",
  description: "Motorcycle Parts & Repair Shop Management System - Sign in to your portal",
};

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<{ notice?: string; error?: string }>;
}) {
  const params = await searchParams;
  const session = await getServerSession();
  if (session.isInactive) {
    if (params?.notice !== "inactive") {
      redirect("/api/auth/force-logout?notice=inactive");
    }
  } else {
    const decision = evaluateRouteAccess("/", session);
    if (decision.action === "REDIRECT" && decision.destination) {
      redirect(decision.destination);
    }
  }

  return (
    <main className="min-h-screen min-h-dvh w-full flex flex-col lg:flex-row bg-[#edf2f7] dark:bg-[#0b1120] transition-colors duration-200 select-none">
      {/* Left Column: Brand Showcase (Clean Minimalist Navy) */}
      <section className="hidden lg:flex relative lg:w-1/2 bg-[#080d1a] dark:bg-[#050811] text-white flex-col justify-center lg:p-16 overflow-hidden lg:min-h-screen lg:border-r border-slate-800/60 dark:border-slate-800/90">
        {/* Subtle ambient accent glow in dark mode */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-600/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute -bottom-32 -right-24 h-80 w-80 rounded-full bg-sky-500/10 blur-3xl"
        />

        <div className="relative z-10 max-w-lg my-auto text-left">
          <h1 className="text-[44px] font-bold tracking-tight text-white leading-[1.18]">
            Parts, repairs and<br /> sales in one place.
          </h1>
          <p className="mt-4 text-base text-slate-400 dark:text-slate-400 font-normal max-w-md">
            Motorcycle Parts & Repair Shop Management System.
          </p>
        </div>
      </section>

      {/* Right Column: Portal Login Canvas */}
      <section className="relative w-full lg:w-1/2 flex-1 flex flex-col items-center justify-center px-4 py-16 sm:p-8 lg:p-16 bg-[#edf2f7] dark:bg-[#0b1120] min-h-dvh lg:min-h-screen transition-colors duration-200">
        {/* Floating Theme Toggle (Light / Dark Mode Switcher) */}
        <div className="absolute top-3 right-3 sm:top-5 sm:right-5 lg:top-6 lg:right-6 z-20">
          <ThemeToggle />
        </div>

        <AuthCard initialNotice={params?.notice} />
      </section>
    </main>
  );
}
