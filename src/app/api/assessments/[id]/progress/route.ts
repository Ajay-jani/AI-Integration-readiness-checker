import { connection } from "next/server";
import { getProgress } from "@/lib/report/queries";

export async function GET(_req: Request, ctx: RouteContext<"/api/assessments/[id]/progress">) {
  await connection(); // always dynamic
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const p = await getProgress(id);
  if (!p) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json(p, { headers: { "cache-control": "no-store" } });
}
