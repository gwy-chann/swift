import { NextResponse, type NextRequest } from "next/server";
import { logoutAction } from "@/lib/auth/actions";
import { forceLogoutNoticeSchema } from "@/specs/142-harden-api-routes-server-actions-scanner/contracts/api-hardening";

export const dynamic = "force-dynamic";

/**
 * Route Handler used to cleanly clear auth cookies, sign out of Supabase,
 * auto clock-out any active shift, and redirect to the login page with a notice.
 * Used as a safe redirect target from Server Components (which cannot mutate cookies).
 */
export async function GET(request: NextRequest) {
  const rawNotice = request.nextUrl.searchParams.get("notice") ?? "inactive";
  const parsedNotice = forceLogoutNoticeSchema.safeParse(rawNotice);
  const notice = parsedNotice.success ? parsedNotice.data : "inactive";

  try {
    await logoutAction();
  } catch {
    // Proceed with redirect even if cleanup throws
  }

  const destination = new URL(`/?notice=${encodeURIComponent(notice)}`, request.url);
  return NextResponse.redirect(destination, { status: 307 });
}
