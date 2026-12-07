"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { AlertCircle, Wrench } from "lucide-react";
import type { ServiceCartItem } from "@/lib/types/cart";

export interface LaborPricingModalProps {
  isOpen: boolean;
  serviceItems: ServiceCartItem[];
  nonServiceSubtotal: number;
  discountRate: number;
  isProcessing?: boolean;
  onClose: () => void;
  onConfirm: (priceMap: Record<string, number>) => void;
}

interface LinePricingDraft {
  isFree: boolean;
  priceInput: string;
}

function buildInitialDrafts(serviceItems: ServiceCartItem[]): Record<string, LinePricingDraft> {
  const drafts: Record<string, LinePricingDraft> = {};
  for (const item of serviceItems) {
    const isExplicitFreeCustom = item.code.startsWith("CUST-LAB-") && item.price <= 0;
    drafts[item.id] = {
      isFree: isExplicitFreeCustom,
      priceInput: item.price > 0 ? item.price.toFixed(2) : ""
    };
  }
  return drafts;
}

export function LaborPricingModal({
  isOpen,
  serviceItems,
  nonServiceSubtotal,
  discountRate,
  isProcessing = false,
  onClose,
  onConfirm
}: Readonly<LaborPricingModalProps>) {
  const [drafts, setDrafts] = useState<Record<string, LinePricingDraft>>(() =>
    buildInitialDrafts(serviceItems)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  // Reset drafts whenever modal transitions to open
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setDrafts(buildInitialDrafts(serviceItems));
      setErrors({});
    }
  }

  // Handle ESC key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isProcessing) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isProcessing, onClose]);

  const setItemFreeMode = (id: string, isFree: boolean) => {
    setDrafts((prev) => {
      const current = prev[id] ?? { isFree: false, priceInput: "" };
      return {
        ...prev,
        [id]: {
          ...current,
          isFree
        }
      };
    });
    setErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const setItemPriceInput = (id: string, value: string) => {
    setDrafts((prev) => {
      const current = prev[id] ?? { isFree: false, priceInput: "" };
      return {
        ...prev,
        [id]: {
          ...current,
          priceInput: value
        }
      };
    });
    setErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  // Live preview of labor subtotal and grand order total
  const preview = useMemo(() => {
    let laborSubtotal = 0;
    for (const item of serviceItems) {
      const draft = drafts[item.id];
      if (!draft || draft.isFree) continue;
      const parsed = Number.parseFloat(draft.priceInput);
      if (Number.isFinite(parsed) && parsed > 0) {
        laborSubtotal += parsed * item.qty;
      }
    }
    const subtotal = Math.round((nonServiceSubtotal + laborSubtotal) * 100) / 100;
    const discountAmount = Math.round(subtotal * discountRate * 100) / 100;
    const grandTotal = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
    return {
      laborSubtotal: Math.round(laborSubtotal * 100) / 100,
      grandTotal
    };
  }, [serviceItems, drafts, nonServiceSubtotal, discountRate]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (isProcessing) return;

      const nextErrors: Record<string, string> = {};
      const priceMap: Record<string, number> = {};

      for (const item of serviceItems) {
        const draft = drafts[item.id] ?? { isFree: item.price <= 0, priceInput: "" };
        if (draft.isFree) {
          priceMap[item.id] = 0;
        } else {
          const parsed = Number.parseFloat(draft.priceInput);
          if (!Number.isFinite(parsed) || parsed <= 0) {
            nextErrors[item.id] = "Enter a valid price greater than ₱0.00, or mark as Free.";
          } else {
            priceMap[item.id] = Math.round(parsed * 100) / 100;
          }
        }
      }

      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }

      setErrors({});
      onConfirm(priceMap);
    },
    [serviceItems, drafts, isProcessing, onConfirm]
  );

  if (!isOpen) return null;

  const isFreeOrder = preview.grandTotal <= 0;
  let confirmButtonLabel = "Proceed to Payment";
  if (isProcessing) {
    confirmButtonLabel = "Processing...";
  } else if (isFreeOrder) {
    confirmButtonLabel = "Complete Free Order";
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="labor-pricing-modal-title"
    >
      <div className="w-full max-w-lg bg-bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border bg-bg-surface flex items-center justify-between">
          <div>
            <h2 id="labor-pricing-modal-title" className="text-base font-bold text-text-primary">
              Labor Service Pricing
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Choose whether each labor service is Free or enter the final price
            </p>
          </div>
          <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-md bg-primary-light text-primary border border-primary/20 shrink-0">
            {serviceItems.length} {serviceItems.length === 1 ? "Service" : "Services"}
          </span>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
            {serviceItems.map((item, index) => {
              const draft = drafts[item.id] ?? { isFree: item.price <= 0, priceInput: "" };
              const itemError = errors[item.id];
              const parsedUnit = Number.parseFloat(draft.priceInput);
              const lineTotal =
                draft.isFree || !Number.isFinite(parsedUnit) || parsedUnit <= 0
                  ? 0
                  : parsedUnit * item.qty;

              return (
                <div
                  key={item.id}
                  data-testid={`labor-pricing-item-${item.code}`}
                  className="p-3.5 rounded-xl bg-bg-surface border border-border space-y-3"
                >
                  {/* Service Title Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-primary shrink-0" />
                        <p className="text-xs font-bold text-text-primary truncate">
                          {item.name}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[10px] text-text-muted">
                        <span className="font-mono font-semibold">{item.code}</span>
                        {item.bay && (
                          <span className="px-1.5 py-0.5 rounded bg-bg-muted font-medium">
                            {item.bay}
                          </span>
                        )}
                        {item.qty > 1 && (
                          <span className="font-mono font-bold text-text-secondary">
                            Qty: {item.qty}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {draft.isFree ? (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-success-light text-success border border-success/30">
                          Free
                        </span>
                      ) : (
                        <span className="text-xs font-mono font-extrabold text-primary">
                          ₱{lineTotal.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Free vs Paid Toggle */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid={`labor-free-btn-${item.code}`}
                      onClick={() => setItemFreeMode(item.id, true)}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                        draft.isFree
                          ? "bg-success-light border-success text-success ring-1 ring-success/30"
                          : "bg-bg-base border-border text-text-secondary hover:bg-bg-hover"
                      }`}
                    >
                      Free (₱0.00)
                    </button>
                    <button
                      type="button"
                      data-testid={`labor-paid-btn-${item.code}`}
                      onClick={() => setItemFreeMode(item.id, false)}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                        !draft.isFree
                          ? "bg-primary-light border-primary text-primary ring-1 ring-primary/30"
                          : "bg-bg-base border-border text-text-secondary hover:bg-bg-hover"
                      }`}
                    >
                      Manual Price
                    </button>
                  </div>

                  {/* Manual Price Input (when not Free) */}
                  {!draft.isFree && (
                    <div>
                      <label
                        htmlFor={`labor-price-input-${item.id}`}
                        className="block text-[11px] font-semibold text-text-secondary mb-1"
                      >
                        {item.qty > 1 ? "Unit Price (PHP ₱)" : "Labor Price (PHP ₱)"}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold font-mono text-text-muted">
                          ₱
                        </span>
                        <input
                          id={`labor-price-input-${item.id}`}
                          data-testid={`labor-price-input-${item.code}`}
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={draft.priceInput}
                          onChange={(e) => setItemPriceInput(item.id, e.target.value)}
                          placeholder="0.00"
                          autoFocus={index === 0}
                          className={`w-full pl-7 pr-3 py-2 text-xs font-mono font-bold rounded-lg bg-bg-input border text-text-primary placeholder:text-text-muted transition-colors focus:outline-hidden ${
                            itemError
                              ? "border-danger focus:ring-1 focus:ring-danger"
                              : "border-border focus:border-primary focus:ring-1 focus:ring-primary/20"
                          }`}
                        />
                      </div>
                      {itemError && (
                        <p className="mt-1 text-[11px] text-danger flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{itemError}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Updated Totals Preview */}
            <div className="p-3.5 rounded-xl bg-bg-base border border-border space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Labor Total</span>
                <span className="font-mono font-bold text-text-primary">
                  {preview.laborSubtotal <= 0
                    ? "₱0.00 (Free)"
                    : `₱${preview.laborSubtotal.toFixed(2)}`}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-border">
                <span className="text-xs font-extrabold text-text-primary uppercase tracking-wider">
                  Updated Order Total
                </span>
                <span
                  data-testid="labor-pricing-grand-total"
                  className={`text-base font-black font-mono ${
                    isFreeOrder ? "text-success" : "text-primary"
                  }`}
                >
                  ₱{preview.grandTotal.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-4 border-t border-border bg-bg-surface grid grid-cols-2 gap-3 w-full">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg border border-border text-text-secondary hover:text-text-primary hover:bg-bg-hover transition-colors cursor-pointer text-center disabled:opacity-50"
            >
              Back to Cart
            </button>
            <button
              type="submit"
              data-testid="labor-pricing-confirm-btn"
              disabled={isProcessing}
              className={`w-full py-2.5 px-4 text-xs font-extrabold uppercase tracking-wider rounded-lg text-text-light transition-colors shadow-sm cursor-pointer text-center disabled:opacity-50 ${
                isFreeOrder
                  ? "bg-success hover:opacity-90"
                  : "bg-primary hover:bg-primary-hover"
              }`}
            >
              {confirmButtonLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
