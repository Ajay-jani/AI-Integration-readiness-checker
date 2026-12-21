import { connection } from "next/server";
import { isAdmin } from "@/lib/auth/admin";
import { reportUrl } from "@/lib/leads/service";
import { renderAuditHtml } from "@/lib/report/audit-html";
import { logoSvg } from "@/lib/report/pdf";
import { getPublicReport } from "@/lib/report/public";

/** Printable audit (same document as the PDF). Used where no headless browser is available; "Save as PDF" from the print dialog. */
export async function GET(req: Request, ctx: RouteContext<"/scan/[id]/audit">) {
  await connection();
  const { id } = await ctx.params;
  const report = await getPublicReport(id, { forceUnlock: await isAdmin() });
  if (!report || !report.readiness) return new Response("Not found", { status: 404 });
  if (!report.unlocked) return Response.redirect(new URL(`/scan/${id}`, req.url), 303);
  const autoPrint = new URL(req.url).searchParams.get("print") === "1";
  const html = renderAuditHtml(report, { logoSvg: await logoSvg(), reportUrl: reportUrl(id), autoPrint });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex" } });
}
