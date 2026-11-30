"use client";

import React, { useState } from "react";
import type { FaqItem } from "@/lib/manual/types";
import { HelpCircle, ChevronDown, ChevronUp } from "lucide-react";

interface FaqAccordionProps {
  faqs: FaqItem[];
  roleTitle: string;
}

export function FaqAccordion({ faqs, roleTitle }: Readonly<FaqAccordionProps>) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set([faqs[0]?.id || ""]));

  function toggleFaq(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleAll() {
    if (openIds.size === faqs.length) {
      setOpenIds(new Set());
    } else {
      setOpenIds(new Set(faqs.map((f) => f.id)));
    }
  }

  if (faqs.length === 0) {
    return null;
  }

  const allOpen = openIds.size === faqs.length;

  return (
    <section className="bg-bg-surface border border-border rounded-xl p-5 sm:p-6 mb-6 shadow-xs print:hidden">
      <div className="flex items-center justify-between gap-3 mb-4 border-b border-border pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-info-light text-info border border-info/30">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-text-primary">
              Frequently Asked Questions ({roleTitle})
            </h2>
            <p className="text-xs text-text-secondary">
              Direct operational answers to real shop floor scenarios.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleAll}
          className="text-xs font-bold text-primary hover:underline cursor-pointer shrink-0"
        >
          {allOpen ? "Collapse All" : "Expand All"}
        </button>
      </div>

      <div className="space-y-2.5">
        {faqs.map((faq) => {
          const isOpen = openIds.has(faq.id);
          return (
            <div
              key={faq.id}
              className="border border-border rounded-lg overflow-hidden bg-bg-base/40"
            >
              <button
                type="button"
                onClick={() => toggleFaq(faq.id)}
                className="w-full flex items-center justify-between gap-3 p-3.5 text-left hover:bg-bg-base transition-colors cursor-pointer"
                aria-expanded={isOpen}
              >
                <span className="text-xs sm:text-sm font-bold text-text-primary">
                  {faq.question}
                </span>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-text-muted shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-text-muted shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="px-3.5 pb-3.5 pt-1 text-xs sm:text-sm text-text-secondary leading-relaxed border-t border-border/50 bg-bg-surface">
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
