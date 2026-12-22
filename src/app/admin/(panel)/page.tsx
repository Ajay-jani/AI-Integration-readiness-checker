import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { LeadsBoard, type BoardSite } from "@/components/leads-board";
import { EmptyState, formatDate, ToolHeader } from "@/components/ui";
import { countTrashed, LIST_LIMIT, listAssessmentSummaries } from "@/lib/report/queries";

export const metadata = { title: "Scans" };

export default function AdminHome() {
  return (
    <>
      <ToolHeader title="Scans" description="Every website we scanned, newest first." actions={<Link href="/" className="t-btn">Open the public tool</Link>} />
      <Suspense fallback={<div className="t-card h-48 animate-pulse" aria-label="Loading" />}>
        <Rows />
      </Suspense>
    </>
  );
}

const DAY = 86_400_000;
function daysAgo(d: Date, now: number) {
  const n = Math.floor(now / DAY) - Math.floor(d.getTime() / DAY);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n < 14 ? `${n} days ago` : formatDate(d).replace(/,.*$/, "");
}

async function Rows() {
  await connection();
  const [rows, trashCount] = await Promise.all([listAssessmentSummaries(), countTrashed()]);
  if (!rows.length) {
    return (
      <>
        <EmptyState title="No scans yet" action={<Link href="/admin/new" className="t-btn t-btn--gold">Scan a website</Link>}>
          They appear here as soon as a visitor or one of us scans a website.
        </EmptyState>
        {/* Keeps the trash link, and the "Undo" message after the last scan was moved to the trash */}
        <LeadsBoard sites={[]} trashCount={trashCount} />
      </>
    );
  }
  // One card per website: the same site is often scanned several times. Rows are newest first and stay that way.
  const now = new Date().getTime();
  const byHost = new Map<string, BoardSite>();
  for (const r of rows) {
    const site = byHost.get(r.host) ?? { host: r.host, scans: [], leads: [] };
    byHost.set(r.host, site);
    site.scans.push({ id: r.id, score: r.readinessScore, status: r.status, visitor: r.origin === "public", hasLead: Boolean(r.lead), pages: r.pages, ideas: r.opportunities, date: formatDate(r.createdAt), when: daysAgo(r.createdAt, now) });
    if (!r.lead) continue;
    const walkthrough = Boolean(r.lead.walkthroughRequestedAt);
    const known = site.leads.find((l) => l.email.toLowerCase() === r.lead!.email.toLowerCase());
    if (known) known.walkthrough ||= walkthrough; // same person on an older scan: keep their request visible
    else site.leads.push({ name: r.lead.name, email: r.lead.email, emailStatus: r.lead.emailStatus, walkthrough });
  }
  const sites = [...byHost.values()];
  return (
    <>
      {rows.length === LIST_LIMIT && <p className="mb-3 text-small text-secondary">Showing the latest {LIST_LIMIT} scans.</p>}
      <LeadsBoard sites={sites} trashCount={trashCount} />
    </>
  );
}
