"use client";

import React from "react";
import type { RoleManualData } from "@/lib/manual/types";

interface PrintableCheatSheetProps {
  data: RoleManualData;
}

export function PrintableCheatSheet({ data }: Readonly<PrintableCheatSheetProps>) {
  return (
    <div
      className="hidden print:block text-black bg-white p-6 font-sans text-xs leading-relaxed max-w-4xl mx-auto"
      data-testid="printable-cheat-sheet"
    >
      {/* Print Document Header */}
      <div className="border-b-2 border-black pb-3 mb-4 flex items-center justify-between">
        <div>
          <div className="text-xl font-black tracking-tight uppercase">
            SWIFT POS & INVENTORY SYSTEM
          </div>
          <div className="text-sm font-bold text-gray-800">
            {data.cheatSheetTitle}
          </div>
        </div>
        <div className="text-right text-[11px] font-mono text-gray-600">
          <div>ROLE: {data.role.toUpperCase()}</div>
          <div>STATION REFERENCE CARD</div>
        </div>
      </div>

      {/* Role Mission Box */}
      <div className="border border-black p-2.5 rounded mb-4 bg-gray-50">
        <span className="font-bold text-[11px] uppercase tracking-wider block mb-0.5">
          Role Objective:
        </span>
        <p className="text-xs text-gray-800 font-medium">
          {data.roleMission}
        </p>
      </div>

      {/* Cheat Sheet Columns */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        {data.cheatSheetSections.map((section) => (
          <div
            key={section.id}
            className="border border-gray-400 rounded p-3 break-inside-avoid"
          >
            <h3 className="font-black text-xs uppercase tracking-wide border-b border-gray-300 pb-1 mb-2">
              {section.heading}
            </h3>
            <ul className="space-y-1 text-[11px]">
              {section.keyPoints.map((point, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-bold text-gray-500">•</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            {section.alert && (
              <div className="mt-2 pt-1.5 border-t border-gray-200 text-[10px] font-bold text-gray-700 italic">
                NOTICE: {section.alert}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Core Procedures Summary */}
      <div className="border-t-2 border-black pt-3 mt-4">
        <h3 className="font-black text-xs uppercase tracking-wider mb-2">
          Everyday Standard Operating Procedures (Quick Steps)
        </h3>
        <div className="grid grid-cols-1 gap-2">
          {data.procedures.slice(0, 4).map((proc) => (
            <div
              key={proc.id}
              className="border border-gray-300 rounded p-2 text-[10px] break-inside-avoid"
            >
              <span className="font-bold text-black uppercase">
                {proc.title}
              </span>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-gray-700">
                {proc.steps.map((s) => (
                  <span key={s.stepNumber}>
                    <strong>({s.stepNumber})</strong> [{s.actionVerb}] {s.instruction}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Print Footer */}
      <div className="mt-6 pt-2 border-t border-gray-300 flex items-center justify-between text-[10px] text-gray-500 font-mono">
        <span>Confidential - For Internal SWIFT Staff Operations Only</span>
        <span>Laminate and station at designated shop terminal</span>
      </div>
    </div>
  );
}
