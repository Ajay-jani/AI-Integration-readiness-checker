import { scoreColor } from "@/lib/report/plain";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, ButtonLink, Card, EmptyState, formatDate, PageHeader, StatusBadge } from "@/components/ui";
import { listAssessmentSummaries } from "@/lib/report/queries";

export const metadata = { title: "Leads & scans" };

const EMAIL_TONE = { sent: "success", failed: "error", skipped: "warning", pending: "neutral" } as const;
const EMAIL_LABEL = { sent: "Audit emailed", failed: "Email failed", skipped: "Email not configured", pending: "Sending…" } as const;

export default function AdminHome() {
  return (
    <>
      <PageHeader
        eyebrow="Encircle team"
        title="Leads & scans"
        description="Every scan from the public tool and the team, newest first. Open a scan for the full technical report with all evidence."
        actions={
          <ButtonLink href="/" variant="secondary">
            Open the public tool
          </ButtonLink>
        }
      />
      <Suspense fallback={<div className="h-48 animate-pulse rounded-[var(--radius-lg)] border border-line bg-surface" aria-label="Loading" />}>
        <Rows />
      </Suspense>
    </>
  );
}

async function Rows() {
  await connection();
  const rows = await listAssessmentSummaries();
  if (!rows.length) {
    return (
      <EmptyState title="No scans yet" action={<ButtonLink href="/">Open the public tool</ButtonLink>}>
        Scans appear here as soon as a visitor (or a team member) runs one.
      </EmptyState>
    );
  }
  return (
    <Card className="overflow-hidden" reveal={0}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-[14px]">
          <caption className="sr-only">Scans and leads</caption>
          <thead className="border-b border-line bg-surface-warm text-[12.5px] text-secondary">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Website</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">Score</th>
              <th scope="col" className="px-4 py-3 font-semibold">Status</th>
              <th scope="col" className="px-4 py-3 font-semibold">Lead</th>
              <th scope="col" className="px-4 py-3 font-semibold">Follow-up</th>
              <th scope="col" className="px-4 py-3 font-semibold">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {rows.map((r) => (
              <tr key={r.id} className="align-top transition-colors hover:bg-surface-warm">
                <td className="px-4 py-3.5">
                  <Link href={`/admin/scans/${r.id}`} className="font-semibold text-heading underline-offset-4 hover:underline">
                    {r.host}
                  </Link>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                    <Badge tone={r.origin === "public" ? "gold" : "neutral"}>{r.origin === "public" ? "Visitor" : "Team"}</Badge>
                    {r.pages} pages · {r.opportunities} ideas
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right font-display text-[18px] font-extrabold tabular-nums text-heading" style={r.readinessScore != null ? { color: scoreColor(r.readinessScore).text } : undefined}>
                  {r.readinessScore ?? "–"}
                </td>
                <td className="px-4 py-3.5">
                  <StatusBadge status={r.status} />
                </td>
                <td className="px-4 py-3.5">
                  {r.lead ? (
                    <>
                      <div className="font-semibold text-heading">{r.lead.name}</div>
                      <a href={`mailto:${r.lead.email}`} className="text-[13px] text-gold-text underline-offset-4 hover:underline">
                        {r.lead.email}
                      </a>
                    </>
                  ) : (
                    <span className="text-[13px] text-muted">{r.origin === "public" ? "No details given" : "—"}</span>
                  )}
                </td>
                <td className="space-y-1 px-4 py-3.5">
                  {r.lead && <Badge tone={EMAIL_TONE[r.lead.emailStatus]}>{EMAIL_LABEL[r.lead.emailStatus]}</Badge>}
                  {r.lead?.walkthroughRequestedAt && (
                    <div>
                      <Badge tone="success">Walkthrough requested</Badge>
                    </div>
                  )}
                  <div>
                    <Link href={`/scan/${r.id}`} className="text-[12.5px] text-secondary underline-offset-4 hover:underline">
                      Visitor view ↗
                    </Link>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-[13px] text-secondary">{formatDate(r.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
