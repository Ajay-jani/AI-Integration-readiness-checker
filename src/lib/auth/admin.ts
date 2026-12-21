import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ADMIN_COOKIE, sessionSecret, verifySession, type AdminSession } from "./session";

/** Server-side check for admin pages and actions (defence in depth: proxy.ts also guards /admin). */
export async function requireAdmin(): Promise<AdminSession> {
  await connection(); // the expiry check reads the clock: always request-time, never prerendered
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  const s = await verifySession(token, sessionSecret());
  if (!s) redirect("/admin/login");
  return s;
}

/** Non-redirecting check, for route handlers that also serve admins (e.g. the audit PDF). */
export async function isAdmin(): Promise<boolean> {
  await connection();
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  return Boolean(await verifySession(token, sessionSecret()));
}
