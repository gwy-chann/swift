import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session-guards";
import { logoutAction } from "@/lib/auth/actions";
import { getStaffUserRole } from "@/lib/admin/user-actions";
import { createSanitizedErrorResponse } from "@/lib/security/api-guard";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

/**
 * Lightweight heartbeat endpoint polled by logged-in staff terminals
 * (and checked on tab focus/visibility) to verify the account is still Active.
 * If the account was marked Inactive or Suspended, immediately terminates the
 * session server-side and signals the client to redirect to the login page.
 */
export async function GET() {
  try {
    const session = await getServerSession();

    if (session.isInactive) {
      try {
        await logoutAction();
      } catch {
        // Non-blocking cleanup
      }

      return NextResponse.json(
        {
          active: false,
          status: "Inactive",
          reason: "inactive",
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    if (!session.isAuthenticated) {
      return NextResponse.json(
        {
          active: false,
          status: "Unauthenticated",
          reason: "unauthenticated",
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    if (session.userId) {
      const dbRole = await getStaffUserRole(session.userId);
      const isPortalRoleMismatch =
        dbRole !== null &&
        ((dbRole === "admin" && session.role !== "admin") ||
          (dbRole !== "admin" && session.role === "admin"));
      const isStaffRoleMismatch =
        dbRole !== null &&
        Boolean(session.staffRole) &&
        session.staffRole?.toLowerCase() !== "staff" &&
        dbRole !== session.staffRole?.toLowerCase();

      if (isPortalRoleMismatch || isStaffRoleMismatch) {
        try {
          await logoutAction();
        } catch {
          // Non-blocking cleanup
        }

        return NextResponse.json(
          {
            active: false,
            status: "RoleUpdated",
            reason: "role_updated",
          },
          { status: 200, headers: NO_STORE_HEADERS }
        );
      }
    }

    return NextResponse.json(
      {
        active: true,
        status: "Active",
        userId: session.userId ?? null,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return createSanitizedErrorResponse(err, {
      route: "GET /api/auth/session-status",
      code: "SESSION_STATUS_CHECK_FAILED",
      userMessage: "Unable to verify session status.",
    });
  }
}
