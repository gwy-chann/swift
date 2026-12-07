"use client";

import React, { useState, useEffect } from "react";
import { AlertCircle } from "lucide-react";
import {
  CUSTOM_LABOR_BAYS,
  buildCustomLaborService
} from "@/lib/pos/custom-labor";
import { sanitizeDescriptionInput } from "@/lib/utils/input-sanitization";
import type { LaborService } from "@/lib/types/service";

export interface CustomLaborModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddService: (service: LaborService) => void;
}

export function CustomLaborModal({
  isOpen,
  onClose,
  onAddService
}: Readonly<CustomLaborModalProps>) {
  const [description, setDescription] = useState("");
  const [bay, setBay] = useState<string>(CUSTOM_LABOR_BAYS[2]);
  const [isFree, setIsFree] = useState<boolean>(false);
  const [priceInput, setPriceInput] = useState<string>("");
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

  if (!isOpen) return null;

  const parsedPrice = priceInput.trim() === "" ? NaN : Number.parseFloat(priceInput);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let manualPrice: number | undefined;
    if (isFree) {
      manualPrice = 0;
    } else if (!Number.isNaN(parsedPrice)) {
      manualPrice = parsedPrice;
    }

    const result = buildCustomLaborService({
      description,
      bay,
      isFree,
      price: manualPrice
    });

    if (!result.success || !result.service) {
      setError(result.error || "Please complete all required fields.");
      return;
    }

    onAddService(result.service);
    setDescription("");
    setIsFree(false);
    setPriceInput("");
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
        {/* Header */}
        <div className="p-4 border-b border-border bg-bg-surface flex items-center justify-between gap-3">
          <div>
            <h3 id="custom-labor-modal-title" className="text-sm font-bold text-text-primary">
              Add Custom Labor Service
            </h3>
            <p className="text-[11px] text-text-secondary mt-0.5">
              Mark the labor as Free or enter a manual price decided at the counter
            </p>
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

          {/* Job Description */}
          <div>
            <label
              htmlFor="custom-labor-description"
              className="block text-xs font-semibold text-text-secondary mb-1"
            >
              Job / Labor Description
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

          {/* Free vs Paid Selection */}
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-text-secondary">
              Labor Pricing
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsFree(false);
                  setError(null);
                }}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                  !isFree
                    ? "bg-primary-light border-primary text-primary ring-1 ring-primary/30"
                    : "bg-bg-card border-border text-text-secondary hover:bg-bg-hover"
                }`}
              >
                Paid (Manual Price)
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsFree(true);
                  setError(null);
                }}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                  isFree
                    ? "bg-success-light border-success text-success ring-1 ring-success/30"
                    : "bg-bg-card border-border text-text-secondary hover:bg-bg-hover"
                }`}
              >
                Free of Charge (₱0.00)
              </button>
            </div>

            {isFree ? (
              <div className="p-3.5 bg-success-light/60 border border-success/30 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-success block">Complimentary Service</span>
                  <span className="text-[11px] text-text-secondary">
                    No labor charge will be added to the ticket.
                  </span>
                </div>
                <span className="text-lg font-mono font-black text-success">₱0.00</span>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="custom-labor-price"
                  className="block text-xs font-semibold text-text-secondary mb-1"
                >
                  Labor Price (PHP ₱)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold font-mono text-text-muted">
                    ₱
                  </span>
                  <input
                    id="custom-labor-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={priceInput}
                    onChange={(e) => {
                      setPriceInput(e.target.value);
                      setError(null);
                    }}
                    placeholder="0.00"
                    className="w-full pl-7 pr-3 py-2 text-xs font-mono font-bold bg-bg-input border border-border rounded-lg text-text-primary focus:border-primary outline-hidden"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Equal-Width Action Buttons */}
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
