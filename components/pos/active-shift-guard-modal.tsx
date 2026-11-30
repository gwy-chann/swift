'use client';

import React, { useEffect, useCallback } from 'react';
import { AlertCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { ShiftStateStatus } from '@/lib/store/punch-store';

export interface ActiveShiftGuardModalProps {
  isOpen: boolean;
  shiftStatus?: ShiftStateStatus;
  currentStaff?: string | null;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  description?: string;
  requirementNotice?: string;
}

export function ActiveShiftGuardModal({
  isOpen,
  shiftStatus = 'idle',
  currentStaff,
  onClose,
  title: customTitle,
  subtitle: customSubtitle,
  description: customDescription,
  requirementNotice: customRequirementNotice,
}: Readonly<ActiveShiftGuardModalProps>) {
  const router = useRouter();

  const handleNavigateToClock = useCallback(() => {
    onClose();
    router.push('/staff/clock');
  }, [onClose, router]);

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  let title = customTitle || 'Active Shift Required';
  let description =
    customDescription ||
    'You must clock in / time in before processing customer orders. All completed sales and inventory decrements must be attributed to an active cashier on duty.';

  if (!customTitle && !customDescription) {
    if (shiftStatus === 'break') {
      title = 'Shift Currently on Break';
      description =
        'Your shift is currently paused on break. Cashiers must resume their active shift before processing customer sales.';
    } else if (shiftStatus === 'completed') {
      description =
        'Your previous shift has ended. Please clock in for a new shift to resume ringing up customer sales.';
    }
  } else if (!customTitle && shiftStatus === 'break') {
    title = 'Shift Currently on Break';
  }

  const subtitle = customSubtitle || 'Staff Accountability & Sales Attribution Guard';
  const requirementNotice =
    customRequirementNotice ||
    'Shift Time-In Requirement: Transactions cannot be settled without an accountable on-duty employee. Navigate to the Punch Clock to record your shift punch.';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="active-shift-guard-title"
      aria-describedby="active-shift-guard-description"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn"
    >
      <div className="w-full max-w-md bg-bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden animate-scaleIn">
        {/* Modal Header */}
        <div className="p-4 border-b border-border bg-warning/15 flex items-center justify-between">
          <div>
            <h3 id="active-shift-guard-title" className="text-sm font-extrabold text-text-primary">
              {title}
            </h3>
            <p className="text-[11px] text-warning font-semibold mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-bg-base border border-border">
            <AlertCircle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p id="active-shift-guard-description" className="text-xs text-text-secondary leading-relaxed">
                {description}
              </p>
              {currentStaff && (
                <p className="text-[11px] text-text-muted">
                  Logged in staff: <span className="font-semibold text-text-primary">{currentStaff}</span>
                </p>
              )}
            </div>
          </div>

          <div className="text-[11px] text-text-muted bg-bg-surface/50 p-2.5 rounded-lg border border-border-subtle">
            💡 <span className="font-medium">Notice:</span> {requirementNotice}
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-2 w-full">
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-bg-base hover:bg-bg-hover text-text-secondary border border-border transition-colors cursor-pointer text-center"
            >
              Dismiss
            </button>
            <button
              type="button"
              data-testid="time-in-punch-clock-button"
              onClick={handleNavigateToClock}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold bg-primary hover:bg-primary-hover text-text-light shadow-sm transition-colors cursor-pointer text-center"
            >
              <span>Go to Punch Clock</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
