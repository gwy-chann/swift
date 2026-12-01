"use client";

import React, { useState, useMemo, useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { calculateProRatedLaborCharge } from "@/lib/admin/pricing-utils";
import {
  CUSTOM_LABOR_BAYS,
  CUSTOM_LABOR_PRESETS,
  buildCustomLaborService
} from "@/lib/pos/custom-labor";
import { sanitizeDescriptionInput } from "@/lib/utils/input-sanitization";
import type { LaborService } from "@/lib/types/service";

export interface CustomLaborModalProps {
  isOpen: boolean;
  hourlyLaborRate: number;
  onClose: () => void;
  onAddService: (service: LaborService) => void;
}

export function CustomLaborModal({
  isOpen,
  hourlyLaborRate,
  onClose,
  onAddService
}: Readonly<CustomLaborModalProps>) {
  const [description, setDescription] = useState("");
  const [bay, setBay] = useState<string>(CUSTOM_LABOR_BAYS[2]);
  const [selectedMinutes, setSelectedMinutes] = useState<number>(60);
  const [customMinutes, setCustomMinutes] = useState<string>("60");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const parsedMinutes = useMemo(() => {
    const val = Number.parseInt(customMinutes, 10);
    return Number.isNaN(val) ? 0 : val;
  }, [customMinutes]);

  const estimatedCharge = useMemo(() => {
    return calculateProRatedLaborCharge(parsedMinutes, hourlyLaborRate);
  }, [parsedMinutes, hourlyLaborRate]);

  if (!isOpen) return null;

  const handleSelectPreset = (minutes: number) => {
    setSelectedMinutes(minutes);
    setCustomMinutes(minutes.toString());
    setError(null);
  };

  const handleCustomMinutesChange = (val: string) => {
    setCustomMinutes(val);
    const parsed = Number.parseInt(val, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      setSelectedMinutes(parsed);
    } else {
      setSelectedMinutes(0);
    }
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const result = buildCustomLaborService(
      {
        description,
        durationMinutes: parsedMinutes,
        bay
      },
      hourlyLaborRate
    );

    if (!result.success || !result.service) {
      setError(result.error || "Please complete all required fields.");
      return;
    }

    onAddService(result.service);
    setDescription("");
    setSelectedMinutes(60);
    setCustomMinutes("60");
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-labor-modal-title"
    >
      <div className="w-full max-w-lg bg-bg-surface border border-border rounded-xl shadow-xl overflow-hidden">
        {/* Clean Header (SIAA-119) */}
        <div className="p-4 border-b border-border bg-bg-surface flex items-center justify-between gap-3">
          <div>
            <h3 id="custom-labor-modal-title" className="text-sm font-bold text-text-primary">
              Add Custom / Diagnostic Labor
            </h3>
            <p className="text-[11px] text-text-secondary mt-0.5">
              Pro-rated automatically using the active shop hourly benchmark
            </p>
          </div>
          <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-md bg-primary-light text-primary border border-primary/20 shrink-0">
            ₱{hourlyLaborRate.toFixed(2)}/hr
          </span>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-danger-light text-danger text-xs flex items-center gap-2 border border-danger/20">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Job Description */}
          <div>
            <label
              htmlFor="custom-labor-description"
              className="block text-xs font-semibold text-text-secondary mb-1"
            >
              Job / Diagnostic Description
            </label>
            <input
              id="custom-labor-description"
              type="text"
              value={description}
              onChange={(e) => {
                const raw = e.target.value;
                const sanitized = sanitizeDescriptionInput(raw);
                setDescription(sanitized);
                if (raw !== sanitized) {
                  setError("Special characters are not allowed in job description.");
                } else {
                  setError(null);
                }
              }}
              placeholder="e.g., Electrical Wiring Trace, Custom Exhaust Bracket Weld"
              className="w-full px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
              autoFocus
            />
            <span className="text-[10px] text-text-muted mt-0.5 block">
              Letters, numbers, spaces, commas, and periods only (no special characters)
            </span>
          </div>

          {/* Repair Bay Allocation */}
          <div>
            <label
              htmlFor="custom-labor-bay"
              className="block text-xs font-semibold text-text-secondary mb-1"
            >
              Repair Bay Allocation
            </label>
            <select
              id="custom-labor-bay"
              value={bay}
              onChange={(e) => setBay(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
            >
              {CUSTOM_LABOR_BAYS.map((bayOption) => (
                <option key={bayOption} value={bayOption}>
                  {bayOption}
                </option>
              ))}
            </select>
          </div>

          {/* Duration Presets */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-text-secondary">
                Technician Bay Duration
              </span>
              <span className="text-[11px] font-mono text-text-muted">
                {parsedMinutes > 0
                  ? `${parsedMinutes} mins (${(parsedMinutes / 60).toFixed(2)} hrs)`
                  : "Enter duration"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {CUSTOM_LABOR_PRESETS.map((preset) => {
                const isSelected = selectedMinutes === preset.minutes;
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => handleSelectPreset(preset.minutes)}
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "bg-primary-light border-primary text-primary shadow-xs ring-1 ring-primary/30"
                        : "bg-bg-card border-border hover:bg-bg-hover text-text-secondary"
                    }`}
                  >
                    <span className="text-xs font-bold font-mono block">{preset.label}</span>
                    <span className="text-[10px] text-text-muted block truncate">
                      {preset.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Minutes & Live Quote */}
          <div className="p-3.5 bg-bg-card border border-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="custom-labor-minutes"
                className="text-xs font-semibold text-text-secondary whitespace-nowrap"
              >
                Custom Minutes:
              </label>
              <div className="relative w-28">
                <input
                  id="custom-labor-minutes"
                  type="number"
                  min={1}
                  max={1440}
                  value={customMinutes}
                  onChange={(e) => handleCustomMinutesChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 pr-9 text-xs font-mono font-bold bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-text-muted pointer-events-none">
                  min
                </span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block">
                Pro-Rated Labor Fee
              </span>
              <span className="text-lg font-mono font-black text-primary">
                ₱{estimatedCharge.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Equal-Width Action Buttons (SIAA-119) */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="w-full px-4 py-2 rounded-lg text-xs font-semibold bg-bg-card border border-border text-text-secondary hover:bg-bg-hover hover:text-text-primary transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full px-4 py-2 rounded-lg text-xs font-bold bg-primary hover:bg-primary-hover text-text-light shadow-xs transition-colors cursor-pointer"
            >
              Add to Cart
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
