import React from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft, BookOpen } from "lucide-react";

export const metadata = {
  title: "SWIFT Role-Dedicated User Manual",
  description: "Standard operating procedures and operational guides for SWIFT POS & Inventory Management System.",
};

export default function ManualLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-bg-base flex flex-col">
      {/* Top Header */}
      <header className="h-16 px-4 sm:px-6 bg-bg-surface border-b border-border flex items-center justify-between shrink-0 sticky top-0 z-20 select-none print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-bg-base hover:bg-bg-hover text-text-secondary hover:text-text-primary border border-border text-xs font-bold transition-colors cursor-pointer"
            aria-label="Back to System"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back</span>
          </Link>

          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-primary-light text-primary border border-primary-border">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <Link href="/manual" className="text-sm sm:text-base font-black text-text-primary tracking-tight">
                SWIFT <span className="text-primary">User Manual</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <nav className="hidden md:flex items-center gap-1 text-xs font-bold text-text-secondary">
            <Link
              href="/manual/cashier"
              className="px-2.5 py-1 rounded hover:bg-bg-hover hover:text-text-primary transition-colors"
            >
              Cashier
            </Link>
            <span className="text-text-muted">•</span>
            <Link
              href="/manual/mechanic"
              className="px-2.5 py-1 rounded hover:bg-bg-hover hover:text-text-primary transition-colors"
            >
              Mechanic
            </Link>
            <span className="text-text-muted">•</span>
            <Link
              href="/manual/inventory"
              className="px-2.5 py-1 rounded hover:bg-bg-hover hover:text-text-primary transition-colors"
            >
              Inventory
            </Link>
            <span className="text-text-muted">•</span>
            <Link
              href="/admin/manual"
              className="px-2.5 py-1 rounded hover:bg-bg-hover hover:text-text-primary transition-colors text-primary font-bold"
            >
              User Manual
            </Link>
          </nav>

          <ThemeToggle />
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
