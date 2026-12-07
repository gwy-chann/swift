"use client";

import React, { useState, useEffect } from "react";
import { AlertCircle } from "lucide-react";
import type { LaborService } from "@/lib/types/service";
import {
  sanitizeDescriptionInput,
  hasDisallowedDescriptionChars,
} from "@/lib/utils/input-sanitization";

interface EditServiceModalProps {
  isOpen: boolean;
  service: LaborService | null;
  onClose: () => void;
  onSave: (
    serviceId: string,
    updates: {
      name?: string;
      bay?: string;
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
  onClose,
  onSave
}: Readonly<{
  service: LaborService;
  onClose: () => void;
  onSave: EditServiceModalProps["onSave"];
}>) {
  const isStandardBay = STANDARD_BAYS.includes(service.bay);
  const [name, setName] = useState(service.name);
  const [bay, setBay] = useState(isStandardBay ? service.bay : "CUSTOM");
  const [isCustomBay, setIsCustomBay] = useState(!isStandardBay);
  const [customBayText, setCustomBayText] = useState(isStandardBay ? "" : service.bay);
  const [description, setDescription] = useState(service.description || "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please specify a service title.");
      return;
    }

    const selectedBay = isCustomBay ? customBayText.trim() : bay;
    if (!selectedBay) {
      setError("Please specify a repair bay allocation.");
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
        description: description.trim() || undefined,
        reason: reason.trim() || "Workshop service details update"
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
            Edit Workshop Service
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
            Adjustment Reason (Optional)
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
            placeholder="e.g. Updated repair bay allocation or service scope"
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
            <span>{isSaving ? "Saving..." : "Save Changes"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

export function EditServiceModal({
  isOpen,
  service,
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
        onClose={onClose}
        onSave={onSave}
      />
    </div>
  );
}
