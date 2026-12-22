import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProgressTracker } from "@/components/progress-tracker";
import { MailIcon } from "@/components/icons";
import { ScoreChip } from "@/components/scan/bits";
import { SourcesProvider } from "@/components/scan/sources";
import { Ask, Brief, Ideas, Proof, questionCount, sourceUses, Website } from "@/components/scan/views";
import { PrintButton, Workspace } from "@/components/scan/workspace";
import { Badge, Callout, formatDate, StatusBadge, ToolHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { groupSources } from "@/lib/report/brief";
import { scoreScale } from "@/lib/report/plain";
import { getAssessmentView, getProgress } from "@/lib/report/queries";
import { TrashScanButton } from "./trash-button";

export const metadata = { title: "Scan" };

export default function ScanPage({ params }: PageProps<"/admin/scans/[id]">) {
  return (
    <Suspense fallback={<div className="t-card h-96 animate-pulse" aria-label="Loading the scan" />}>
      <Scan params={params} />
    </Suspense>
  );
}

async function Scan({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const progress = await getProgress(id);
  if (!progress) notFound();

  if (progress.status === "queued" || progress.status === "running") {
    return (
      <>
        <ToolHeader title={progress.host} description="Scanning now. You can leave this page, the scan carries on without you." />
        <div className="max-w-3xl">
          <ProgressTracker id={id} initial={progress} />
        </div>
      </>
    );
  }

  const view = await getAssessmentView(id);
  if (!view) notFound();
  const { assessment: a, lead } = view;
  const trash = <TrashScanButton id={id} trashed={Boolean(a.trashedAt)} />;

  if (a.status === "failed" && !view.pages.length) {
    return (
      <>
        <ToolHeader title={a.host} actions={trash} />
        <Callout tone="error" title="We could not read this website">
          {a.error ?? view.stages.find((s) => s.stage === "discover")?.message ?? "Something went wrong."} Check that the address opens in a normal browser, then scan it again.
        </Callout>
      </>
    );
  }

  const name = (view.profile?.data as { businessName?: string | null } | undefined)?.businessName ?? a.host;
  const groups = groupSources(view.evidence, sourceUses(view));
  return (
    <SourcesProvider groups={groups}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <ScoreChip score={a.readinessScore} large />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2.5 text-card font-extrabold leading-tight tracking-[-0.02em] text-heading">
              {name}
              {a.status !== "completed" && <StatusBadge status={a.status} />}
              {a.trashedAt && <Badge tone="warning">In the trash</Badge>}
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-small text-secondary">
              {a.readinessScore != null && <><span>{scoreScale(a.readinessScore).heading}</span><span aria-hidden>·</span></>}
              <a href={a.targetUrl} target="_blank" rel="noopener noreferrer" className="break-all underline decoration-line-strong underline-offset-4 hover:text-heading hover:decoration-gold">{a.targetUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}</a>
              <span aria-hidden>·</span>
              <span>{formatDate(a.completedAt ?? a.createdAt)}</span>
            </p>
          </div>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <Link href={`/scan/${id}`} className="t-btn">See the visitor&rsquo;s report</Link>
          <PrintButton />
          {trash}
        </div>
      </header>
      {lead && (
        // Personal data: shown to the signed-in team only, and left out of the PDF and the copied tickets
        <p className="no-print mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-sm)] bg-gold-wash px-4 py-2.5 text-small text-ink">
          <MailIcon size={16} />
          <span><strong className="text-heading">{lead.name}</strong> {lead.walkthroughRequestedAt ? "asked for a walkthrough." : "left their details."}</span>
          <a href={`mailto:${lead.email}`} className="font-semibold text-heading underline decoration-gold underline-offset-4">{lead.email}</a>
        </p>
      )}
      <Workspace
        tabs={[
          { id: "brief", label: "Brief", panel: <Brief view={view} /> },
          { id: "ideas", label: "Ideas", count: view.opportunities.length, panel: <Ideas view={view} /> },
          { id: "site", label: "Website", panel: <Website view={view} /> },
          { id: "ask", label: "Ask the client", count: questionCount(view), panel: <Ask view={view} /> },
          { id: "proof", label: "Proof", count: groups.filter((g) => g.uses.length).length, panel: <Proof view={view} groups={groups} /> },
        ]}
      />
    </SourcesProvider>
  );
}
