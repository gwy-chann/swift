"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { PortalRole } from "@/lib/auth/types";
import { ALL_DEMO_ACCOUNTS, PORTAL_CONFIG } from "@/lib/auth/constants";
import {
  authenticateUserAction,
  cancelStaffPinChallengeAction,
} from "@/lib/auth/actions";
import { saveTerminalRole } from "@/lib/auth/storage";
import { punchStore } from "@/lib/store/punch-store";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";

interface LoginFormProps {
  selectedRole: PortalRole;
  email: string;
  setEmail: (email: string) => void;
  password: string;
  setPassword: (password: string) => void;
  rememberTerminal: boolean;
  setRememberTerminal: (remember: boolean) => void;
  initialNotice?: string | null;
  onRoleChange?: (role: PortalRole) => void;
}

function getInitialErrorMessage(notice?: string | null): string | null {
  if (notice === "inactive") {
    return "Account is inactive. Please contact your workshop administrator.";
  }
  if (notice === "role_updated") {
    return "Your account role was updated. Please sign in again.";
  }
  return null;
}

export function LoginForm({
  selectedRole,
  email,
  setEmail,
  password,
  setPassword,
  rememberTerminal,
  setRememberTerminal,
  initialNotice,
}: Readonly<LoginFormProps>) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    getInitialErrorMessage(initialNotice)
  );

  const portalConfig = PORTAL_CONFIG[selectedRole];

  const [prevRole, setPrevRole] = useState(selectedRole);
  if (selectedRole !== prevRole) {
    setPrevRole(selectedRole);
    setErrorMessage(null);
  }

  // Clear any existing legacy PIN challenge token on mount
  useEffect(() => {
    cancelStaffPinChallengeAction().catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const targetEmail = email.trim() || portalConfig.demoAccount.email;
    const targetPassword = password.trim();

    if (!targetEmail) {
      setErrorMessage("Please enter your username or email.");
      return;
    }

    if (!targetPassword) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setIsLoading(true);

    try {
      // Save terminal preference if checked
      if (rememberTerminal) {
        saveTerminalRole(selectedRole);
      } else {
        saveTerminalRole(null);
      }

      const result = await authenticateUserAction({
        email: targetEmail,
        password: targetPassword,
        selectedRole,
        rememberTerminal,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        setIsLoading(false);
        return;
      }

      // Sync active staff in punchStore if demo account or session user
      const matchedDemo = ALL_DEMO_ACCOUNTS.find(
        (a) => a.email.toLowerCase() === targetEmail.toLowerCase()
      );
      if (matchedDemo?.id) {
        punchStore.switchStaff({
          id: matchedDemo.id,
          name: matchedDemo.name || matchedDemo.label,
          role: matchedDemo.staffRole || matchedDemo.role,
          startOffShift: true,
        });
      } else if ("session" in result && result.session) {
        punchStore.switchStaff({
          id: result.session.id,
          name: result.session.name,
          role: result.session.staffRole || result.session.role,
          startOffShift: true,
        });
      }

      // Route directly to destination page
      if (result.redirectTo) {
        router.push(result.redirectTo);
        router.refresh();
      }
    } catch (err) {
      console.error("Login submission error:", err);
      setErrorMessage("An unexpected error occurred. Please try again.");
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMessage && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs flex items-start gap-2 animate-fadeIn"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Username or Email Field */}
      <div>
        <label
          htmlFor="authUsername"
          className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
        >
          Username or email
        </label>
        <input
          id="authUsername"
          type="text"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={portalConfig.demoAccount.email}
          disabled={isLoading}
          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 text-base sm:text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-blue-500 focus:ring-1 focus:ring-slate-900 dark:focus:ring-blue-500/40 transition-colors"
        />
      </div>

      {/* Password Field */}
      <div>
        <label
          htmlFor="authPassword"
          className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
        >
          Password
        </label>
        <div className="relative">
          <input
            id="authPassword"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            disabled={isLoading}
            className="w-full min-h-[44px] px-3.5 py-2.5 pr-12 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 text-base sm:text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-blue-500 focus:ring-1 focus:ring-slate-900 dark:focus:ring-blue-500/40 transition-colors"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            disabled={isLoading}
            tabIndex={-1}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Remember Terminal & Forgot Password */}
      <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 pt-1">
        <label className="flex items-center gap-2 cursor-pointer select-none py-1">
          <input
            type="checkbox"
            checked={rememberTerminal}
            onChange={(e) => setRememberTerminal(e.target.checked)}
            disabled={isLoading}
            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0f172a] dark:text-blue-500 focus:ring-[#0f172a] dark:focus:ring-blue-500 accent-[#0f172a] dark:accent-blue-500 cursor-pointer"
          />
          <span className="font-medium text-slate-700 dark:text-slate-300 text-xs sm:text-xs">
            Remember this terminal
          </span>
        </label>

        <button
          type="button"
          onClick={() =>
            alert(
              "Please contact your shop administrator to reset your credentials."
            )
          }
          className="font-bold text-slate-900 dark:text-blue-400 dark:hover:text-blue-300 hover:underline transition-colors cursor-pointer py-1 text-xs"
        >
          Forgot password?
        </button>
      </div>

      {/* Submit Action Button */}
      <button
        type="submit"
        disabled={isLoading}
        className={`w-full min-h-[46px] mt-2 py-3 px-4 rounded-lg font-semibold text-sm text-white bg-[#0f172a] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 active:scale-[0.99] transition-all cursor-pointer shadow-md dark:shadow-lg dark:shadow-blue-950/50 flex items-center justify-center gap-2 ${
          isLoading ? "opacity-75 cursor-not-allowed" : ""
        }`}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Authenticating...</span>
          </>
        ) : (
          <span>{portalConfig.submitLabel}</span>
        )}
      </button>
    </form>
  );
}
