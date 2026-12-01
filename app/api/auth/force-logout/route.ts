import { NextResponse, type NextRequest } from "next/server";
import { logoutAction } from "@/lib/auth/actions";

export const dynamic = "force-dynamic";

/**
 * Route Handler used to cleanly clear auth cookies, sign out of Supabase,
 * auto clock-out any active shift, and redirect to the login page with a notice.
 * Used as a safe redirect target from Server Components (which cannot mutate cookies).
 */
export async function GET(request: NextRequest) {
  const notice = request.nextUrl.searchParams.get("notice") || "inactive";

  try {
    await logoutAction();
  } catch {
    // Proceed with redirect even if cleanup throws
  }

  const destination = new URL(`/?notice=${encodeURIComponent(notice)}`, request.url);
  return NextResponse.redirect(destination, { status: 307 });
}
