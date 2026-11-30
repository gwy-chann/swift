"use client";

import React from "react";
import Link from "next/link";
import type { ManualProcedure, ManualAlert, ManualStep } from "@/lib/manual/types";
import {
  ExternalLink,
  Lightbulb,
  AlertTriangle,
  AlertOctagon,
  Info,
} from "lucide-react";

interface ProcedureCardProps {
  procedure: ManualProcedure;
}

export function ProcedureCard({ procedure }: Readonly<ProcedureCardProps>) {
  function renderActionVerbBadge(verb: ManualStep["actionVerb"]) {
    let colorClasses = "bg-primary-light text-primary border-primary-border";

    switch (verb) {
      case "Scan":
        colorClasses = "bg-info-light text-info border-info/30";
        break;
      case "Enter":
        colorClasses = "bg-secondary/10 text-secondary border-secondary/20";
        break;
      case "Inspect":
      case "Count":
      case "Verify":
        colorClasses = "bg-accent-light text-accent border-accent/30";
        break;
      case "Print":
        colorClasses = "bg-success-light text-success border-success/30";
        break;
      default:
        break;
    }

    return (
      <span
        className={`px-2 py-0.5 rounded text-[11px] font-black uppercase tracking-wider border shrink-0 ${colorClasses}`}
      >
        {verb}
      </span>
    );
  }

  function renderAlertBox(alert: ManualAlert, index: number) {
    let containerClasses = "bg-info-light border-info/30 text-info";
    let icon = <Info className="w-4 h-4 shrink-0 mt-0.5" />;
    let label = alert.title || "TIP";

    if (alert.type === "important") {
      containerClasses = "bg-accent-light border-accent/30 text-accent";
      icon = <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />;
      label = alert.title || "IMPORTANT";
    } else if (alert.type === "caution") {
      containerClasses = "bg-danger-light border-danger/30 text-danger";
      icon = <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" />;
      label = alert.title || "CAUTION";
    } else if (alert.type === "tip") {
      containerClasses = "bg-primary-light border-primary-border text-primary";
      icon = <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />;
      label = alert.title || "OPERATIONAL TIP";
    }

    return (
      <div
        key={`alert-${index}`}
        className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs sm:text-sm font-medium ${containerClasses}`}
      >
        {icon}
        <div>
          <span className="font-bold uppercase tracking-wider text-[11px] block mb-0.5">
            [{label}]
          </span>
          <p className="text-text-primary text-xs sm:text-[13px] leading-relaxed">
            {alert.message}
          </p>
        </div>
      </div>
    );
  }

  return (
    <article
      id={procedure.id}
      className="bg-bg-surface border border-border rounded-xl p-5 sm:p-6 space-y-4 shadow-xs transition-shadow hover:shadow-sm"
      data-testid={`procedure-${procedure.id}`}
    >
      {/* Header: Title, Summary & Jump Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3.5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-bold text-text-primary">
              {procedure.title}
            </h2>
            {(procedure as unknown as { roleOrigin?: string }).roleOrigin && (
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-bg-base border border-border text-text-secondary uppercase tracking-wider">
                {(procedure as unknown as { roleOrigin?: string }).roleOrigin}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
            {procedure.summary}
          </p>
        </div>

        {procedure.routePath && (
          <Link
            href={procedure.routePath}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-base hover:bg-bg-hover text-text-primary border border-border text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <span>{procedure.routeLabel || "Open Screen"}</span>
            <ExternalLink className="w-3.5 h-3.5 text-text-muted" />
          </Link>
        )}
      </div>

      {/* Numbered Step Instructions */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold text-text-muted uppercase tracking-wider">
          Numbered Action Steps
        </h3>
        <ol className="space-y-2">
          {procedure.steps.map((step) => (
            <li
              key={step.stepNumber}
              className="flex items-start gap-3 p-2.5 rounded-lg bg-bg-base/70 border border-border-subtle hover:bg-bg-base transition-colors"
            >
              {/* Step Number Circle */}
              <span className="w-5 h-5 rounded-full bg-secondary text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                {step.stepNumber}
              </span>

              {/* Action Verb Badge */}
              {renderActionVerbBadge(step.actionVerb)}

              {/* Step Instruction & Optional Detail */}
              <div className="text-xs sm:text-sm text-text-primary leading-snug">
                <span>{step.instruction}</span>
                {step.detail && (
                  <p className="text-xs text-text-secondary mt-0.5 italic">
                    {step.detail}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Visual Alerts (Tip, Important, Caution) */}
      {procedure.alerts && procedure.alerts.length > 0 && (
        <div className="space-y-2 pt-1">
          {procedure.alerts.map((alert, idx) => renderAlertBox(alert, idx))}
        </div>
      )}

      {/* Tags Footer */}
      {procedure.tags && procedure.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/50">
          <span className="text-[10px] uppercase font-bold text-text-muted tracking-wider mr-1">
            Tags:
          </span>
          {procedure.tags.map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-bg-base text-text-muted border border-border-subtle"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}
