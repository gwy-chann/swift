"use client";

import { useEffect, useRef } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "../supabase/client.ts";
import { logoutAction } from "../auth/actions.ts";
import { punchStore } from "../store/punch-store.ts";

export interface SessionStatusResponse {
  active?: boolean;
  status?: string;
  reason?: string;
  userId?: string | null;
}

export interface UseStaffStatusGuardOptions {
  userId?: string;
  enabled?: boolean;
  pollIntervalMs?: number;
}

/**
 * Pure helper to determine whether a profile status value represents a deactivated account.
 */
export function isDeactivatedStatus(status: unknown): boolean {
  return status === "Inactive" || status === "Suspended";
}

/**
 * Pure helper to evaluate a /api/auth/session-status response and decide
 * whether the currently logged-in staff terminal must be automatically logged out.
 */
export function shouldTriggerAutoLogout(payload: SessionStatusResponse | null | undefined): {
  shouldLogout: boolean;
  notice: string;
} {
  if (!payload) {
    return { shouldLogout: false, notice: "inactive" };
  }

  if (payload.reason === "role_updated") {
    return { shouldLogout: true, notice: "role_updated" };
  }

  if (payload.reason === "inactive" || isDeactivatedStatus(payload.status)) {
    return { shouldLogout: true, notice: "inactive" };
  }

  return { shouldLogout: false, notice: "inactive" };
}

/**
 * Monitors the currently authenticated staff member's account status in real time.
 * If an admin marks the staff member as Inactive (or Suspended), this hook immediately
 * clears local shift state, terminates the server session, and redirects to the login
 * screen with the inactive account notice.
 *
 * Uses three layered mechanisms for reliability:
 * 1. Supabase Realtime Broadcast (`staff-status:<userId>`) — instant sub-100ms push from toggleUserStatusAction.
 * 2. Supabase Realtime Postgres CDC (`public.profiles` UPDATE) — instant push on any direct DB status change.
 * 3. Periodic + focus/visibility heartbeat polling (`/api/auth/session-status`) — resilient fallback if WebSockets drop or in offline/demo mode.
 */
export function useStaffStatusGuard({
  userId,
  enabled = true,
  pollIntervalMs = 5000,
}: UseStaffStatusGuardOptions): void {
  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    if (!enabled || !userId) {
      return;
    }

    let isMounted = true;

    const triggerForcedLogout = async (notice = "inactive") => {
      if (isLoggingOutRef.current || !isMounted) {
        return;
      }
      isLoggingOutRef.current = true;

      try {
        punchStore.resetShiftOnLogout(userId);
      } catch {
        // Non-blocking local store cleanup
      }

      try {
        await logoutAction();
      } catch {
        // Fallback to hard redirect via force-logout endpoint if server action fails
        window.location.replace(`/api/auth/force-logout?notice=${encodeURIComponent(notice)}`);
        return;
      }

      window.location.replace(`/?notice=${encodeURIComponent(notice)}`);
    };

    const checkSessionStatus = async () => {
      if (isLoggingOutRef.current || !isMounted) {
        return;
      }

      try {
        const res = await fetch("/api/auth/session-status", {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        });

        if (!res.ok) {
          return;
        }

        const data = (await res.json()) as SessionStatusResponse;
        const decision = shouldTriggerAutoLogout(data);
        if (decision.shouldLogout) {
          await triggerForcedLogout(decision.notice);
        }
      } catch {
        // Suppress transient network errors; next heartbeat or realtime event will retry
      }
    };

    // 1. Subscribe to Supabase Realtime (Broadcast + Postgres CDC on public.profiles)
    let supabase: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null = null;

    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      try {
        supabase = createClient();
        channel = supabase
          .channel(`staff-status:${userId}`)
          .on("broadcast", { event: "ACCOUNT_DEACTIVATED" }, () => {
            void triggerForcedLogout("inactive");
          })
          .on("broadcast", { event: "ROLE_UPDATED" }, () => {
            void triggerForcedLogout("role_updated");
          })
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "profiles",
              filter: `id=eq.${userId}`,
            } as const,
            (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
              const nextRecord = payload.new as Record<string, unknown> | undefined;
              const prevRecord = payload.old as Record<string, unknown> | undefined;
              const nextStatus = nextRecord?.status;
              if (isDeactivatedStatus(nextStatus)) {
                void triggerForcedLogout("inactive");
                return;
              }
              if (
                nextRecord?.role &&
                prevRecord?.role &&
                nextRecord.role !== prevRecord.role
              ) {
                void triggerForcedLogout("role_updated");
              }
            }
          )
          .subscribe();
      } catch {
        // Fallback to polling if Realtime client initialization fails
      }
    }

    // 2. Heartbeat polling + immediate check on tab focus / visibility return
    const intervalId = setInterval(() => {
      void checkSessionStatus();
    }, pollIntervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkSessionStatus();
      }
    };

    const handleWindowFocus = () => {
      void checkSessionStatus();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [userId, enabled, pollIntervalMs]);
}
