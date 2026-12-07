import type { ResolvedSession } from "../auth/session-guards.ts";
import type { AiAuthEvaluation, AiAuthProfile, AiRoleScope } from "./types.ts";

const ALLOWED_AI_ROLES = new Set<string>(["admin", "cashier"]);

/**
 * Pure RBAC & active-status evaluator for POST /api/ai/chat.
 * Enforces:
 *  - HTTP 401 when unauthenticated (no userId)
 *  - HTTP 403 when profile is missing, status !== 'Active', or role not in ['admin', 'cashier']
 */
export function evaluateAiChatAccess(
  userId: string | null | undefined,
  profile: AiAuthProfile | null | undefined
): AiAuthEvaluation {
  if (!userId || userId.trim().length === 0) {
    return {
      allowed: false,
      status: 401,
      code: "UNAUTHENTICATED",
      error: "Authentication required to use the SWIFT AI Assistant.",
    };
  }

  if (!profile) {
    return {
      allowed: false,
      status: 403,
      code: "FORBIDDEN_ROLE",
      error: "Access denied. User profile not found.",
    };
  }

  const normalizedStatus = (profile.status ?? "").trim().toLowerCase();
  if (normalizedStatus !== "active") {
    return {
      allowed: false,
      status: 403,
      code: "INACTIVE_ACCOUNT",
      error: "Access denied. Only active accounts can use the SWIFT AI Assistant.",
    };
  }

  const normalizedRole = (profile.role ?? "").trim().toLowerCase();
  if (!ALLOWED_AI_ROLES.has(normalizedRole)) {
    return {
      allowed: false,
      status: 403,
      code: "FORBIDDEN_ROLE",
      error: "Access denied. Only Admin and Cashier roles can use the SWIFT AI Assistant.",
    };
  }

  return {
    allowed: true,
    userId,
    roleScope: normalizedRole as AiRoleScope,
  };
}

/**
 * Pure UI visibility guard for layouts (app/admin/layout.tsx & app/staff/layout.tsx).
 * Determines whether the floating AI Assistant FAB should be mounted and which scope to pass.
 */
export function resolveAiAssistantVisibility(params: {
  isAuthenticated: boolean;
  isInactive?: boolean;
  role?: string | null;
  staffRole?: string | null;
}): { visible: true; roleScope: AiRoleScope } | { visible: false; roleScope: null } {
  if (!params.isAuthenticated || params.isInactive) {
    return { visible: false, roleScope: null };
  }

  const effectiveRole = (params.staffRole || params.role || "").trim().toLowerCase();
  if (effectiveRole === "admin" || effectiveRole === "cashier") {
    return { visible: true, roleScope: effectiveRole };
  }

  return { visible: false, roleScope: null };
}

async function fetchProfileViaSupabase(userId: string): Promise<AiAuthProfile | null> {
  try {
    const { createAdminClient } = await import("../supabase/server.ts");
    const adminClient = createAdminClient();
    const { data: row, error } = await adminClient
      .from("profiles")
      .select("role, status")
      .eq("id", userId)
      .single();

    if (error || !row) return null;
    return {
      role: typeof row.role === "string" ? row.role : null,
      status: typeof row.status === "string" ? row.status : null,
    };
  } catch {
    return null;
  }
}

async function fetchProfileViaPrisma(userId: string): Promise<AiAuthProfile | null> {
  try {
    const { getPrismaClient } = await import("../prisma.ts");
    const prisma = getPrismaClient();
    if (!prisma?.profile?.findUnique) return null;

    const row = await prisma.profile.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!row) return null;

    return {
      role: typeof row.role === "string" ? row.role : null,
      status: typeof row.status === "string" ? row.status : null,
    };
  } catch {
    return null;
  }
}

async function fetchProfile(userId: string): Promise<AiAuthProfile | null> {
  return (
    (await fetchProfileViaSupabase(userId)) ??
    (await fetchProfileViaPrisma(userId))
  );
}

/**
 * Evaluates a resolved SWIFT server session (Supabase Auth or cookie/PIN/demo session)
 * against the AI Assistant RBAC and active-status policy.
 */
export async function resolveAiChatAuthFromSession(
  session: ResolvedSession,
  lookupProfile: (userId: string) => Promise<AiAuthProfile | null> = fetchProfile
): Promise<AiAuthEvaluation> {
  if (session.isInactive) {
    const effectiveRole = (session.staffRole || session.role || "").trim().toLowerCase() || null;
    return evaluateAiChatAccess(session.userId || "inactive-user", {
      role: effectiveRole,
      status: "Inactive",
    });
  }

  if (!session.isAuthenticated) {
    return evaluateAiChatAccess(null, null);
  }

  if (session.source === "supabase") {
    if (!session.userId) {
      return evaluateAiChatAccess(null, null);
    }
    const profile = await lookupProfile(session.userId);
    return evaluateAiChatAccess(session.userId, profile);
  }

  // Cookie-backed / demo / PIN / elevated session (consistent with Admin & Staff layouts)
  const effectiveRole = (session.staffRole || session.role || "").trim().toLowerCase() || null;
  const resolvedUserId = session.userId || `demo-${effectiveRole || "user"}`;

  if (session.userId) {
    const dbProfile = await lookupProfile(session.userId);
    if (dbProfile) {
      return evaluateAiChatAccess(session.userId, dbProfile);
    }
  }

  return evaluateAiChatAccess(resolvedUserId, {
    role: effectiveRole,
    status: "Active",
  });
}

/**
 * Server-side auth & profile lookup using SWIFT's unified server session
 * (Supabase Auth + SWIFT session cookies) and profiles table lookup
 * (Supabase Admin Client with Prisma fallback).
 */
export async function resolveAiChatAuth(): Promise<AiAuthEvaluation> {
  try {
    const { getServerSession } = await import("../auth/session-guards.ts");
    const session = await getServerSession();
    return await resolveAiChatAuthFromSession(session);
  } catch {
    return evaluateAiChatAccess(null, null);
  }
}
