import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarIcon, GlobeIcon, SearchIcon, UsersIcon } from "@/components/icons";
import { LeadsBoard, type BoardSite } from "@/components/leads-board";
import { ButtonLink, EmptyState, formatDate, PageHeader, Stat } from "@/components/ui";
import { listAssessmentSummaries } from "@/lib/report/queries";

export const metadata = { title: "Leads & scans" };

export default function AdminHome() {
  return (
    <>
      <PageHeader
        eyebrow="Encircle team"
        title="Leads & scans"
        description="Every website that was scanned, and who left their details. The newest is at the top."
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

const DAY = 86_400_000;
function daysAgo(d: Date, now: number) {
  const n = Math.floor(now / DAY) - Math.floor(d.getTime() / DAY);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n < 14 ? `${n} days ago` : formatDate(d).replace(/,.*$/, "");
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
  // One card per website: the same site is often scanned several times. Rows are newest first and stay that way.
  const now = new Date().getTime();
  const byHost = new Map<string, BoardSite>();
  for (const r of rows) {
    const site = byHost.get(r.host) ?? { host: r.host, scans: [], leads: [] };
    byHost.set(r.host, site);
    site.scans.push({ id: r.id, score: r.readinessScore, status: r.status, visitor: r.origin === "public", pages: r.pages, ideas: r.opportunities, date: formatDate(r.createdAt), when: daysAgo(r.createdAt, now) });
    if (!r.lead) continue;
    const walkthrough = Boolean(r.lead.walkthroughRequestedAt);
    const known = site.leads.find((l) => l.email.toLowerCase() === r.lead!.email.toLowerCase());
    if (known) known.walkthrough ||= walkthrough; // same person on an older scan: keep their request visible
    else site.leads.push({ name: r.lead.name, email: r.lead.email, emailStatus: r.lead.emailStatus, walkthrough });
  }
  const sites = [...byHost.values()];
  const leads = sites.flatMap((s) => s.leads);
  return (
    <>
      <dl className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat reveal={0} icon={<GlobeIcon />} label="Websites scanned" value={sites.length} />
        <Stat reveal={1} icon={<SearchIcon />} label="Scans in total" value={rows.length} hint={rows.length === 100 ? "the latest 100" : undefined} />
        <Stat reveal={2} icon={<UsersIcon />} label="Left their details" value={leads.length} />
        <Stat reveal={3} icon={<CalendarIcon />} label="Asked for a walkthrough" value={leads.filter((l) => l.walkthrough).length} />
      </dl>
      <LeadsBoard sites={sites} />
    </>
  );
}
