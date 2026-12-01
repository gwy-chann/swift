"use client";

import React, { useState, useSyncExternalStore } from "react";
import { PortalRole } from "@/lib/auth/types";
import { getSavedTerminalRole } from "@/lib/auth/storage";
import { PORTAL_CONFIG } from "@/lib/auth/constants";
import { RoleTabSwitcher } from "./role-tab-switcher";
import { LoginForm } from "./login-form";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getClientSavedRole(): PortalRole {
  return getSavedTerminalRole() || "admin";
}

function getServerSavedRole(): PortalRole {
  return "admin";
}

interface AuthCardProps {
  initialNotice?: string | null;
}

export function AuthCard({ initialNotice }: Readonly<AuthCardProps> = {}) {
  const savedRole = useSyncExternalStore(
    subscribe,
    getClientSavedRole,
    getServerSavedRole
  );

  const [activeRole, setActiveRole] = useState<PortalRole | null>(null);
  const selectedRole = activeRole ?? savedRole;

  const [email, setEmail] = useState<string>(PORTAL_CONFIG[selectedRole]?.demoAccount.email || "admin@swift.local");
  const [password, setPassword] = useState<string>("");
  const [rememberTerminal, setRememberTerminal] = useState<boolean>(true);

  function handleRoleChange(newRole: PortalRole) {
    setActiveRole(newRole);
    setEmail(PORTAL_CONFIG[newRole].demoAccount.email);
    setPassword("");
  }

  return (
    <div className="w-full max-w-[440px] px-2 sm:px-0 flex flex-col items-center">
      {/* Floating Card with Light & Dark Mode Surfaces */}
      <div className="w-full p-6 sm:p-8 md:p-10 rounded-2xl bg-white dark:bg-[#111827] shadow-xl shadow-slate-200/50 dark:shadow-2xl dark:shadow-black/60 border border-slate-200/70 dark:border-slate-800/90 dark:ring-1 dark:ring-white/5 transition-colors duration-200">
        <div className="mb-6">
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Welcome back to SWIFT
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Choose your portal and sign in to continue.
          </p>
        </div>

        {/* Role Selection Switcher */}
        <RoleTabSwitcher
          selectedRole={selectedRole}
          onRoleChange={handleRoleChange}
        />

        {/* Main Login Form */}
        <LoginForm
          selectedRole={selectedRole}
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          rememberTerminal={rememberTerminal}
          setRememberTerminal={setRememberTerminal}
          initialNotice={initialNotice}
          onRoleChange={handleRoleChange}
        />
      </div>

      {/* Footer Info Below Card */}
      <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500 font-normal">
        © 2026 SWIFT Workshop Management. All rights reserved.
      </p>
    </div>
  );
}
