"use client";

import React, { useState } from "react";
import type { RoleManualData } from "@/lib/manual/types";
import { searchManualProcedures, searchManualFaqs } from "@/lib/manual/types";
import { ManualHeader } from "./manual-header";
import { OnboardingChecklist } from "./onboarding-checklist";
import { ProcedureCard } from "./procedure-card";
import { FaqAccordion } from "./faq-accordion";
import { PrintableCheatSheet } from "./printable-cheat-sheet";
import { SearchX } from "lucide-react";

interface RoleManualViewProps {
  data: RoleManualData;
  showRoleBadge?: boolean;
  showTitleBlock?: boolean;
  showOnboarding?: boolean;
  tabs?: React.ReactNode;
}

export function RoleManualView({
  data,
  showRoleBadge = true,
  showTitleBlock = true,
  showOnboarding = true,
  tabs,
}: Readonly<RoleManualViewProps>) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredProcedures = searchManualProcedures(data.procedures, searchQuery);
  const filteredFaqs = searchManualFaqs(data.faqs, searchQuery);

  return (
    <div className="w-full font-sans">
      {/* Screen View */}
      <div className="print:hidden">
        {/* Header with Search and Print Button */}
        <ManualHeader
          data={data}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          showRoleBadge={showRoleBadge}
          showTitleBlock={showTitleBlock}
          tabs={tabs}
        />

        {/* Day-1 Onboarding Checklist (Hidden when showOnboarding is false or actively filtering) */}
        {showOnboarding && !searchQuery && (
          <OnboardingChecklist
            tasks={data.onboardingTasks}
            roleTitle={data.title}
          />
        )}

        {/* Procedures Section */}
        <section className="space-y-4 mb-8">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-text-primary uppercase tracking-wider">
              Standard Operating Procedures ({filteredProcedures.length})
            </h2>
            {searchQuery && (
              <span className="text-xs text-text-muted">
                Filtering by &quot;{searchQuery}&quot;
              </span>
            )}
          </div>

          {filteredProcedures.length > 0 ? (
            <div className="grid grid-cols-1 gap-5">
              {filteredProcedures.map((procedure) => (
                <ProcedureCard key={procedure.id} procedure={procedure} />
              ))}
            </div>
          ) : (
            <div className="p-8 text-center bg-bg-surface border border-border rounded-xl space-y-2">
              <SearchX className="w-8 h-8 text-text-muted mx-auto" />
              <p className="text-sm font-bold text-text-primary">
                No procedures found matching &quot;{searchQuery}&quot;
              </p>
              <p className="text-xs text-text-secondary">
                Try searching for general keywords like &quot;barcode&quot;, &quot;clock&quot;, or &quot;stock&quot;.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-2 text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                Clear Search Filter
              </button>
            </div>
          )}
        </section>

        {/* Frequently Asked Questions */}
        <FaqAccordion faqs={filteredFaqs} roleTitle={data.title} />
      </div>

      {/* Printable Document (Visible only when user prints or clicks Print Cheat-Sheet) */}
      <PrintableCheatSheet data={data} />
    </div>
  );
}
