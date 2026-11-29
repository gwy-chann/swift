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
} = {}) {
  const params = await searchParams;
  const session = await getServerSession();
  const decision = evaluateRouteAccess("/", session);
  if (decision.action === "REDIRECT" && decision.destination) {
    redirect(decision.destination);
  }

  return (
    <main className="min-h-screen min-h-dvh w-full flex flex-col lg:flex-row bg-[#edf2f7] dark:bg-slate-950 transition-colors duration-200 select-none">
      {/* Left Column: Brand Showcase (Clean Minimalist Navy) */}
      <section className="relative w-full lg:w-1/2 bg-[#080d1a] dark:bg-[#050811] text-white flex flex-col justify-center py-10 px-6 sm:py-14 sm:px-10 lg:p-16 overflow-hidden min-h-[180px] sm:min-h-[220px] lg:min-h-screen border-b lg:border-b-0 lg:border-r border-slate-800/60 dark:border-slate-800/80">
        <div className="relative z-10 max-w-lg lg:my-auto text-center lg:text-left mx-auto lg:mx-0">
          <h1 className="text-2xl sm:text-3xl lg:text-[44px] font-bold tracking-tight text-white leading-snug sm:leading-[1.18]">
            Parts, repairs and<br className="hidden sm:inline" /> sales in one place.
          </h1>
          <p className="mt-2.5 sm:mt-4 text-xs sm:text-sm lg:text-base text-slate-400 dark:text-slate-400 font-normal max-w-sm sm:max-w-md mx-auto lg:mx-0">
            Motorcycle Parts & Repair Shop Management System.
          </p>
        </div>
      </section>

      {/* Right Column: Portal Login Canvas */}
      <section className="relative w-full lg:w-1/2 flex-1 flex flex-col items-center justify-center p-4 sm:p-8 lg:p-16 bg-[#edf2f7] dark:bg-slate-950 min-h-[calc(100dvh-180px)] sm:min-h-[calc(100dvh-220px)] lg:min-h-screen">
        {/* Floating Theme Toggle (Light / Dark Mode Switcher) */}
        <div className="absolute top-3 right-3 sm:top-5 sm:right-5 lg:top-6 lg:right-6 z-20">
          <ThemeToggle />
        </div>

        <AuthCard initialNotice={params?.notice} />
      </section>
    </main>
  );
}
