import "server-only";
import { scoreColor, scoreScale } from "@/lib/report/plain";
import { eq } from "drizzle-orm";
import { env } from "@/lib/config/env";
import { getDb } from "@/lib/db/client";
import { assessments, leads } from "@/lib/db/schema";
import { emailLayout, esc, sendMail, type SendResult } from "@/lib/notify/email";
import { renderAuditPdf } from "@/lib/report/pdf";
import { restoreScans } from "@/lib/pipeline/housekeeping";
import { getPublicReport, type PublicReport } from "@/lib/report/public";
import { CONSENT_TEXT } from "./validation";

export class LeadError extends Error {}

const statusOf = (r: SendResult) => r.status;

export function reportUrl(id: string): string | undefined {
  // APP_URL if set; on Vercel the production domain is provided automatically.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = env().APP_URL ?? (vercel ? `https://${vercel}` : undefined);
  return base ? `${base.replace(/\/$/, "")}/scan/${id}` : undefined;
}

/** Saves the visitor's details for a finished scan. Idempotent: a second submit for the same scan keeps the first lead. */
export async function saveLead(assessmentId: string, input: { name: string; email: string }): Promise<{ created: boolean }> {
  const db = await getDb();
  const [a] = await db.select({ status: assessments.status, readinessScore: assessments.readinessScore }).from(assessments).where(eq(assessments.id, assessmentId));
  if (!a) throw new LeadError("This scan no longer exists.");
  if (a.status === "queued" || a.status === "running") throw new LeadError("The scan has not finished yet.");
  if (a.readinessScore === null) throw new LeadError("There is no report for this scan yet. Please scan the website again.");
  const rows = await db
    .insert(leads)
    .values({ assessmentId, name: input.name, email: input.email, consent: true, consentText: CONSENT_TEXT, consentAt: new Date() })
    .onConflictDoNothing()
    .returning({ id: leads.id });
  if (rows.length) await restoreScans([assessmentId]); // the team may have trashed it meanwhile: a new lead must be visible
  return { created: rows.length > 0 };
}

/** Runs after the response: emails the full audit (PDF attached when a browser is available) and notifies the team. */
export async function deliverAudit(assessmentId: string): Promise<void> {
  const db = await getDb();
  const report = await getPublicReport(assessmentId);
  const [lead] = await db.select().from(leads).where(eq(leads.assessmentId, assessmentId));
  if (!report || !lead) return;
  const link = reportUrl(assessmentId);
  let pdf: Buffer | null = null;
  try {
    pdf = await renderAuditPdf(report, link);
  } catch (err) {
    console.error("[audit] PDF failed:", (err as Error).message); // email still goes out, with the report link
  }
  const visitor = await sendMail({
    to: lead.email,
    subject: `Your AI Integration Readiness audit for ${report.host}`,
    html: emailLayout(`Your audit for ${esc(report.host)}`, visitorBody(report, lead.name, link, Boolean(pdf))),
    text: visitorText(report, lead.name, link, Boolean(pdf)),
    attachments: pdf ? [{ filename: `ai-readiness-${report.host}.pdf`, content: pdf, contentType: "application/pdf" }] : undefined,
  });
  await db
    .update(leads)
    .set({ emailStatus: statusOf(visitor), emailError: visitor.status === "sent" ? null : visitor.reason })
    .where(eq(leads.id, lead.id));

  const team = env().NOTIFY_EMAIL;
  if (team) {
    await sendMail({
      to: team,
      replyTo: lead.email,
      subject: `New AI readiness lead: ${report.host} (${report.readiness?.score ?? "–"}/100)`,
      html: emailLayout("New lead from the AI Readiness Checker", teamBody(report, lead.name, lead.email, link)),
      text: `New lead: ${lead.name} <${lead.email}> scanned ${report.url}. Score ${report.readiness?.score ?? "–"}/100. ${link ?? ""}`,
    });
  }
}

/** "Request a Live Prototype / Integration Walkthrough": records the request and sends the scan + findings to the team. */
export async function requestWalkthrough(assessmentId: string): Promise<void> {
  const db = await getDb();
  const [lead] = await db.select().from(leads).where(eq(leads.assessmentId, assessmentId));
  if (!lead) throw new LeadError("Please complete your details first.");
  if (lead.walkthroughRequestedAt) return; // idempotent
  await db.update(leads).set({ walkthroughRequestedAt: new Date(), walkthroughNotifyStatus: "pending" }).where(eq(leads.id, lead.id));
  await restoreScans([assessmentId]);
  const report = await getPublicReport(assessmentId);
  const team = env().NOTIFY_EMAIL;
  const res: SendResult = team && report
    ? await sendMail({
        to: team,
        replyTo: lead.email,
        subject: `Walkthrough requested: ${report.host} (${report.readiness?.score ?? "–"}/100)`,
        html: emailLayout("Live prototype / integration walkthrough requested", teamBody(report, lead.name, lead.email, reportUrl(assessmentId))),
        text: `${lead.name} <${lead.email}> requested a walkthrough for ${report.url}.`,
      })
    : { status: "skipped", reason: "NOTIFY_EMAIL is not configured; the request is visible in the admin panel." };
  await db.update(leads).set({ walkthroughNotifyStatus: res.status }).where(eq(leads.id, lead.id));
}

function cardsList(r: PublicReport): string {
  return r.cards.map((c) => `<li style="margin:0 0 8px"><strong>${esc(c.title)}</strong><br><span style="color:#5d5a6b">${esc(c.effortLabel)} · ${esc(c.connectionLabel)}</span></li>`).join("");
}

function visitorBody(r: PublicReport, name: string, link: string | undefined, hasPdf: boolean): string {
  const score = r.readiness ? `<p style="font-size:15px">Your AI readiness score: <strong style="font-size:22px;color:${scoreColor(r.readiness.score).stroke}">${r.readiness.score}/100</strong> (${esc(scoreScale(r.readiness.score).heading)})</p>` : "";
  return `<p>Hi ${esc(name)},</p><p>Thanks for scanning <strong>${esc(r.host)}</strong>. ${hasPdf ? "Your full audit is attached as a PDF." : "Your full audit is ready to view and save as a PDF from the link below."}</p>
${score}${r.cards.length ? `<p><strong>Recommended AI upgrades</strong></p><ul style="padding-left:18px">${cardsList(r)}</ul>` : ""}
${link ? `<p><a href="${esc(link)}" style="display:inline-block;background:#eda800;color:#1f1d26;padding:10px 18px;border-radius:99px;text-decoration:none;font-weight:600">View your report</a></p>` : ""}
<p>Want to see one working on your site? Reply to this email or use “Ask for a free demo” on the report page.</p>
<p style="color:#6b6778;font-size:12px">These are likely opportunities based on public pages, not a full audit.</p>`;
}

function visitorText(r: PublicReport, name: string, link: string | undefined, hasPdf: boolean): string {
  return [
    `Hi ${name},`,
    `Thanks for scanning ${r.host}. ${hasPdf ? "Your full audit is attached as a PDF." : "Your full audit is ready at the link below."}`,
    r.readiness ? `Your AI readiness score: ${r.readiness.score}/100 (${scoreScale(r.readiness.score).heading})` : "",
    ...r.cards.map((c, i) => `${i + 1}. ${c.title} - ${c.effortLabel}, ${c.connectionLabel}`),
    link ? `View your report: ${link}` : "",
    "These are likely opportunities based on public pages, not a full audit.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function teamBody(r: PublicReport, name: string, email: string, link: string | undefined): string {
  return `<p><strong>${esc(name)}</strong> &lt;${esc(email)}&gt;</p>
<p>Scanned: ${esc(r.url)}<br>Score: <strong>${r.readiness?.score ?? "–"}/100</strong> ${r.readiness ? `(${esc(scoreScale(r.readiness.score).heading)})` : ""}${r.objectiveLabel ? `<br>Objective: ${esc(r.objectiveLabel)}` : ""}${r.businessType ? `<br>Business type: ${esc(r.businessType)}` : ""}</p>
${r.cards.length ? `<ul style="padding-left:18px">${cardsList(r)}</ul>` : "<p>No feature cards met the evidence bar.</p>"}
${link ? `<p><a href="${esc(link)}">Open the visitor report</a></p>` : ""}<p>Full technical report: admin panel → Scans.</p>`;
}
