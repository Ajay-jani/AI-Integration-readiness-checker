import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, sessionSecret, verifySession } from "@/lib/auth/session";

/**
 * The visitor tool (/, /scan/*, /privacy) is public by design (rate-limited per visitor in the scan action).
 * Everything under /admin, except the login page, requires a signed admin session.
 * Admin pages and actions also re-check the session server-side (requireAdmin).
 */
export async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname === "/admin/login") return NextResponse.next();
  const session = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value, sessionSecret());
  if (session) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin/:path*"],
};
