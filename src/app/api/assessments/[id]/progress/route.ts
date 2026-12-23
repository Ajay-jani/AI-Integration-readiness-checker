import { connection } from "next/server";
import { isAdmin } from "@/lib/auth/admin";
import { getProgress, publicProgress } from "@/lib/report/queries";

export async function GET(_req: Request, ctx: RouteContext<"/api/assessments/[id]/progress">) {
  await connection(); // always dynamic
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const p = await getProgress(id);
  if (!p) return Response.json({ error: "not_found" }, { status: 404 });
  // Technical messages are for the signed-in team only; anyone can call this address
  return Response.json((await isAdmin()) ? p : publicProgress(p), { headers: { "cache-control": "no-store" } });
}
