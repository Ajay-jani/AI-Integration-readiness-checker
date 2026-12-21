import { connection } from "next/server";
import { isAdmin } from "@/lib/auth/admin";
import { reportUrl } from "@/lib/leads/service";
import { renderAuditPdf } from "@/lib/report/pdf";
import { getPublicReport } from "@/lib/report/public";

export const maxDuration = 60;

/** Full audit as a PDF. Available once the visitor has completed the lead step (or to a signed-in admin). */
export async function GET(_req: Request, ctx: RouteContext<"/scan/[id]/pdf">) {
  await connection();
  const { id } = await ctx.params;
  const report = await getPublicReport(id, { forceUnlock: await isAdmin() });
  if (!report || !report.readiness) return new Response("Not found", { status: 404 });
  if (!report.unlocked) return Response.redirect(new URL(`/scan/${id}`, _req.url), 303);
  const pdf = await renderAuditPdf(report, reportUrl(id));
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="ai-readiness-${report.host.replace(/[^a-z0-9.-]/gi, "")}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
