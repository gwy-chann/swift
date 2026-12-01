"use client";

import React, { useState, useEffect, useMemo } from "react";
import { AlertCircle } from "lucide-react";
import type { LaborService } from "@/lib/types/service";
import { computeBenchmarkSuggestion } from "@/lib/admin/pricing-utils";
import {
  sanitizeDescriptionInput,
  hasDisallowedDescriptionChars,
} from "@/lib/utils/input-sanitization";

interface EditServiceModalProps {
  isOpen: boolean;
  service: LaborService | null;
  hourlyRate?: number;
  onClose: () => void;
  onSave: (
    serviceId: string,
    updates: {
      name?: string;
      bay?: string;
      rate: number;
      duration: string;
      description?: string;
      reason: string;
    }
  ) => Promise<boolean>;
}

const STANDARD_BAYS = [
  "Bay 1 / Quick Bay",
  "Bay 2 / Scooter Bay",
  "Bay 3 / Mechanical Bay",
  "Bay 4 / Heavy Repair"
];

function EditServiceModalContent({
  service,
  hourlyRate,
  onClose,
  onSave
}: Readonly<{
  service: LaborService;
  hourlyRate: number;
  onClose: () => void;
  onSave: EditServiceModalProps["onSave"];
}>) {
  const isStandardBay = STANDARD_BAYS.includes(service.bay);
  const [name, setName] = useState(service.name);
  const [bay, setBay] = useState(isStandardBay ? service.bay : "CUSTOM");
  const [isCustomBay, setIsCustomBay] = useState(!isStandardBay);
  const [customBayText, setCustomBayText] = useState(isStandardBay ? "" : service.bay);
  const [rate, setRate] = useState(service.rate.toString());
  const [duration, setDuration] = useState(service.duration);
  const [description, setDescription] = useState(service.description || "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const benchmarkSuggestion = useMemo(() => {
    return computeBenchmarkSuggestion(duration, hourlyRate);
  }, [duration, hourlyRate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedRate = Number.parseFloat(rate);
    if (Number.isNaN(parsedRate) || parsedRate <= 0) {
      setError("Please specify a valid flat labor rate greater than ₱0.00.");
      return;
    }

    const selectedBay = isCustomBay ? customBayText.trim() : bay;
    if (!selectedBay) {
      setError("Please specify a repair bay allocation.");
      return;
    }

    if (!duration.trim()) {
      setError("Please provide an estimated service duration.");
      return;
    }

    if (
      hasDisallowedDescriptionChars(description.trim()) ||
      hasDisallowedDescriptionChars(reason.trim())
    ) {
      setError("Description and adjustment reason must not contain special characters.");
      return;
    }

    setIsSaving(true);
    try {
      const success = await onSave(service.id || service.code, {
        name: name.trim(),
        bay: selectedBay,
        rate: parsedRate,
        duration: duration.trim(),
        description: description.trim() || undefined,
        reason: reason.trim() || "Flat rate schedule adjustment"
      });

      if (success) {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update labor service.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full max-w-lg bg-bg-surface border border-border rounded-xl shadow-xl overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border bg-bg-surface flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-text-primary">
            Edit Workshop Service Rate
          </h3>
          <p className="text-[11px] font-mono text-text-muted mt-0.5">{service.code}</p>
        </div>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-danger-light text-danger text-xs flex items-center gap-2 border border-danger/20">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-text-secondary mb-1">
            Service Title
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
              Flat Rate (PHP ₱)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-text-muted">
                ₱
              </span>
              <input
                type="number"
                step="0.01"
                min="1"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                required
                placeholder="0.00"
                className="w-full pl-7 pr-3 py-2 text-xs font-mono font-bold bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
              />
            </div>
            <p className="text-[10px] text-text-muted mt-1">
              Current rate: ₱{service.rate.toFixed(2)}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
              Estimated Duration
            </label>
            <input
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              required
              placeholder="e.g. 45 mins"
              className="w-full px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
            />
          </div>
        </div>

        {benchmarkSuggestion && (
          <div className="px-3 py-2 rounded-lg bg-primary-light/60 border border-primary/20 flex items-center justify-between gap-2">
            <span className="text-[11px] text-text-secondary">
              Benchmark suggestion:{" "}
              <strong className="font-mono text-primary">
                ₱{benchmarkSuggestion.suggestedFee.toFixed(2)}
              </strong>{" "}
              <span className="text-text-muted font-mono">
                ({benchmarkSuggestion.formattedDuration} @ ₱{benchmarkSuggestion.hourlyRate.toFixed(2)}/hr)
              </span>
            </span>
            <button
              type="button"
              onClick={() => setRate(benchmarkSuggestion.suggestedFee.toFixed(2))}
              className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-primary hover:bg-primary-hover text-text-light transition-colors cursor-pointer shrink-0"
            >
              Apply
            </button>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-text-secondary mb-1">
            Repair Bay Assignment
          </label>
          <select
            value={bay}
            onChange={(e) => {
              const val = e.target.value;
              setBay(val);
              setIsCustomBay(val === "CUSTOM");
            }}
            className="w-full px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
          >
            {STANDARD_BAYS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
            <option value="CUSTOM">Custom Repair Bay...</option>
          </select>

          {isCustomBay && (
            <input
              type="text"
              value={customBayText}
              onChange={(e) => setCustomBayText(e.target.value)}
              placeholder="Enter custom bay designation..."
              className="w-full mt-2 px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-text-secondary mb-1">
            Adjustment Reason (Audit Ledger)
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => {
              const raw = e.target.value;
              const sanitized = sanitizeDescriptionInput(raw);
              setReason(sanitized);
              if (raw !== sanitized) {
                setError("Special characters are not allowed in adjustment reason.");
              } else if (error) {
                setError(null);
              }
            }}
            placeholder="e.g. Consumables price adjustment, new tooling"
            className="w-full px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary placeholder:text-text-muted focus:border-primary outline-hidden"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-text-secondary mb-1">
            Service Scope & Description
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => {
              const raw = e.target.value;
              const sanitized = sanitizeDescriptionInput(raw);
              setDescription(sanitized);
              if (raw !== sanitized) {
                setError("Special characters are not allowed in service description.");
              } else if (error) {
                setError(null);
              }
            }}
            placeholder="Detailed description of labor work included..."
            className="w-full px-3 py-2 text-xs bg-bg-input border border-border rounded-lg text-text-primary placeholder:text-text-muted focus:border-primary outline-hidden resize-none"
          />
          <span className="text-[10px] text-text-muted mt-0.5 block">
            Letters, numbers, spaces, commas, and periods only (no special characters)
          </span>
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-border grid grid-cols-2 gap-3 w-full">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-bg-base hover:bg-bg-hover text-text-secondary border border-border transition-colors text-center cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2.5 px-4 rounded-lg text-xs font-bold bg-primary hover:bg-primary-hover text-text-light transition-colors shadow-xs text-center cursor-pointer disabled:opacity-50"
          >
            <span>{isSaving ? "Saving..." : "Save Rate Changes"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

export function EditServiceModal({
  isOpen,
  service,
  hourlyRate = 450,
  onClose,
  onSave
}: Readonly<EditServiceModalProps>) {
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

  if (!isOpen || !service) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg-base/70 backdrop-blur-xs animate-in fade-in duration-150">
      <EditServiceModalContent
        key={service.id || service.code}
        service={service}
        hourlyRate={hourlyRate}
        onClose={onClose}
        onSave={onSave}
      />
    </div>
  );
}
