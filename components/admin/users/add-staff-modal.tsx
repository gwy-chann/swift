"use client";

import React, { useState, useEffect } from "react";
import { AlertCircle, KeyRound, Hash, Eye, EyeOff, Sparkles } from "lucide-react";
import {
  STAFF_NAME_REGEX,
  STAFF_NAME_ERROR_MSG,
  type StaffUserSummary,
} from "@/lib/contracts/user-management";
import { provisionStaffUserAction } from "@/lib/admin/user-actions";

interface AddStaffModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onStaffAdded: (newUser: StaffUserSummary) => void;
  readonly existingEmails?: string[];
}

const ROLE_OPTIONS = [
  { label: "Cashier", value: "cashier" as const },
];

type ProvisionableRole = (typeof ROLE_OPTIONS)[number]["value"];

function generateUnusedEmail(fullName: string, existingEmails: string[]): string {
  const taken = new Set(existingEmails.map((e) => e.trim().toLowerCase()));
  const cleanedSlug = fullName
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .replaceAll(/[^a-z\s]/g, "")
    .trim()
    .replaceAll(/\s+/g, ".");

  const base = cleanedSlug || "cashier";
  let candidate = `${base}@swift.local`;
  let suffix = 2;

  while (taken.has(candidate)) {
    candidate = `${base}${suffix}@swift.local`;
    suffix += 1;
  }

  return candidate;
}

export function AddStaffModal({
  isOpen,
  onClose,
  onStaffAdded,
  existingEmails = [],
}: Readonly<AddStaffModalProps>) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [isEmailManuallyEdited, setIsEmailManuallyEdited] = useState(false);
  const [role, setRole] = useState<ProvisionableRole>("cashier");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const handleFullNameChange = (value: string) => {
    setFullName(value);
    if (!isEmailManuallyEdited) {
      setEmail(value.trim() ? generateUnusedEmail(value, existingEmails) : "");
    }
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    setIsEmailManuallyEdited(value.trim().length > 0);
  };

  const handleAutoGenerateEmail = () => {
    const generated = generateUnusedEmail(fullName, existingEmails);
    setEmail(generated);
    setIsEmailManuallyEdited(false);
  };

  const handlePinChange = (value: string) => {
    // Allow strictly numeric digits up to 4 characters
    const digitsOnly = value.replaceAll(/\D/g, "").slice(0, 4);
    setPin(digitsOnly);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    const trimmedConfirmPassword = confirmPassword.trim();
    const trimmedPin = pin.trim();

    if (!trimmedName || !trimmedEmail) {
      setErrorMsg("Full name and email address are required.");
      return;
    }

    if (!STAFF_NAME_REGEX.test(trimmedName)) {
      setErrorMsg(STAFF_NAME_ERROR_MSG);
      return;
    }

    if (trimmedPassword && trimmedPassword.length < 6) {
      setErrorMsg("Password must be at least 6 characters in length.");
      return;
    }

    if ((trimmedPassword || trimmedConfirmPassword) && trimmedPassword !== trimmedConfirmPassword) {
      setErrorMsg("Passwords do not match. Please confirm your password.");
      return;
    }

    if (trimmedPin && !/^\d{4}$/.test(trimmedPin)) {
      setErrorMsg("PIN must consist of exactly 4 numeric digits.");
      return;
    }

    const effectivePassword = trimmedPassword || "staff123";
    const effectivePin = trimmedPin || "1234";

    setLoading(true);

    try {
      const result = await provisionStaffUserAction({
        fullName: trimmedName,
        email: trimmedEmail,
        role,
        password: effectivePassword,
        pin: effectivePin,
      });

      if (!result.success || !result.data) {
        setErrorMsg(result.error || "Failed to provision staff account.");
        setLoading(false);
        return;
      }

      onStaffAdded(result.data);
      onClose();
      // Reset state
      setFullName("");
      setEmail("");
      setIsEmailManuallyEdited(false);
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      setPin("");
      setShowPin(false);
      setRole("cashier");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      open
      aria-modal="true"
      aria-labelledby="add-staff-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs border-0 m-0 w-full h-full max-w-none max-h-none animate-fadeIn"
    >
      <div className="bg-bg-card border border-border w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-bg-surface">
          <div>
            <h3 id="add-staff-modal-title" className="text-base font-bold text-text-primary">
              Provision New Employee
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Configure profile, credentials, and role (Employee ID is assigned automatically)
            </p>
          </div>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div
              id="add-staff-error-banner"
              data-testid="add-staff-error"
              className="p-3 bg-danger-light border border-danger/30 text-danger rounded-xl text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Full Name */}
          <div>
            <label htmlFor="staff-full-name" className="block text-xs font-semibold text-text-primary mb-1">
              Full Name
            </label>
            <input
              id="staff-full-name"
              data-testid="input-staff-full-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => handleFullNameChange(e.target.value)}
              placeholder="e.g. Maria Santos"
              className="w-full px-3.5 py-2.5 rounded-xl bg-bg-surface border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-hidden focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
            />
          </div>

          {/* Email */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="staff-email" className="block text-xs font-semibold text-text-primary">
                Store Email Address
              </label>
              <button
                type="button"
                onClick={handleAutoGenerateEmail}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto-generate</span>
              </button>
            </div>
            <input
              id="staff-email"
              data-testid="input-staff-email"
              type="email"
              required
              value={email}
              onChange={(e) => handleEmailChange(e.target.value)}
              placeholder="Auto-generated from name (e.g. maria.santos@swift.local)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-bg-surface border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-hidden focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
            />
          </div>

          {/* Temporary Password & Confirm Password Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="staff-password" className="flex items-center gap-1 text-xs font-semibold text-text-primary mb-1">
                <KeyRound className="w-3.5 h-3.5 text-text-secondary" />
                <span>Temporary Password</span>
              </label>
              <div className="relative">
                <input
                  id="staff-password"
                  data-testid="input-staff-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 chars (default: staff123)"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-bg-surface border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-hidden focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="staff-confirm-password" className="flex items-center gap-1 text-xs font-semibold text-text-primary mb-1">
                <KeyRound className="w-3.5 h-3.5 text-text-secondary" />
                <span>Confirm Password</span>
              </label>
              <div className="relative">
                <input
                  id="staff-confirm-password"
                  data-testid="input-staff-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-bg-surface border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-hidden focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Numeric PIN & Role Selection Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="staff-pin" className="flex items-center gap-1 text-xs font-semibold text-text-primary mb-1">
                <Hash className="w-3.5 h-3.5 text-text-secondary" />
                <span>Numeric PIN (4 digits)</span>
              </label>
              <div className="relative">
                <input
                  id="staff-pin"
                  data-testid="input-staff-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => handlePinChange(e.target.value)}
                  placeholder="4 numbers (default: 1234)"
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-bg-surface border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-hidden focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? "Hide PIN" : "Show PIN"}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="staff-role" className="block text-xs font-semibold text-text-primary mb-1">
                Operational Role
              </label>
              <select
                id="staff-role"
                data-testid="select-staff-role"
                value={role}
                onChange={(e) => setRole(e.target.value as ProvisionableRole)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg-surface border border-border text-sm text-text-primary focus:outline-hidden focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-text-muted -mt-2">
            Role automatically determines system access and default workstation permissions.
          </p>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-border w-full">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl border border-border text-xs font-semibold text-text-secondary hover:bg-bg-hover transition-colors text-center cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="btn-submit-add-staff"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-primary text-text-light text-xs font-bold hover:bg-primary-hover shadow-sm transition-colors disabled:opacity-50 text-center cursor-pointer"
            >
              <span>{loading ? "Provisioning..." : "Create Staff Account"}</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
