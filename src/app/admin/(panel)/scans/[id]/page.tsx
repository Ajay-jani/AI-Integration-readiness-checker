import { ScoreRing } from "@/components/score-ring";
import { scoreColor, scoreScale } from "@/lib/report/plain";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { Aura, Reveal } from "@/components/motion";
import { ProgressTracker } from "@/components/progress-tracker";
import { BusinessOverview, FeasibilityDistribution, OpportunityCard, StageNotices, TechnologyTable } from "@/components/report-blocks";
import { ButtonLink, Callout, Card, EvidenceRefs, formatDate, PageHeader, SectionTitle, Stat, StatusBadge } from "@/components/ui";
import { getAssessmentView, getProgress } from "@/lib/report/queries";
import { DeleteScanButton } from "./delete-button";

export default function AssessmentPage({ params }: PageProps<"/admin/scans/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-[var(--radius-lg)] bg-surface" aria-label="Loading assessment" />}>
      <AssessmentContent params={params} />
    </Suspense>
  );
}

async function AssessmentContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const progress = await getProgress(id);
  if (!progress) notFound();

  if (progress.status === "queued" || progress.status === "running") {
    return (
      <>
        <PageHeader eyebrow="Assessment in progress" title={progress.host} description="Analysis runs in the background — you can leave this page and come back. Each stage is checkpointed." />
        <div className="max-w-3xl">
          <ProgressTracker id={id} initial={progress} />
        </div>
      </>
    );
  }

  const view = await getAssessmentView(id);
  if (!view) notFound();
  const { assessment: a } = view;
  const reportHref = `/admin/scans/${id}/report`;
  const narrative = view.report?.narrative as { executiveSummary: string; keyMessage: string; nextSteps: string[]; source: string; rejectedReason?: string } | undefined;
  const businessName = (view.profile?.data as { businessName?: string | null } | undefined)?.businessName;
  const confirmedTech = view.technologies.filter((t) => t.certainty === "confirmed").length;
  const ready = view.feasibilityCounts.find((f) => f.feasibility === "ready")?.count ?? 0;
  const discovery = view.stages.find((s) => s.stage === "discover");

  if (a.status === "failed" && !view.pages.length) {
    return (
      <>
        <PageHeader eyebrow="Assessment failed" title={a.host} actions={<DeleteScanButton id={id} />} />
        <Callout tone="error" title="We could not analyse this website">
          {a.error ?? discovery?.message ?? "Unknown error."} Check the address is public and reachable, then start a new assessment.
        </Callout>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={`AI integration readiness · ${formatDate(a.completedAt ?? a.createdAt)}`}
        title={businessName ?? a.host}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[14.5px]">{a.targetUrl}</span> <StatusBadge status={a.status} />
          </span>
        }
        actions={
          <>
            <ButtonLink href={reportHref} variant="gold">
              Full report
            </ButtonLink>
            <ButtonLink href="/admin/new" variant="secondary">
              New scan
            </ButtonLink>
            <DeleteScanButton id={id} />
          </>
        }
      />

      <div className="space-y-8">
        {narrative && (
          <Reveal as="section" aria-labelledby="key-message" className="panel-dark aura-host overflow-hidden">
            <Aura opacity={0.35} />
            <div className="grid gap-6 p-6 md:grid-cols-[1.3fr_1fr] md:p-10">
              <div>
                <p className="eyebrow-pill">Recommendation</p>
                <h2 id="key-message" className="h-display mt-4 text-[26px] text-white md:text-[34px]">
                  {narrative.keyMessage}
                </h2>
                <p className="mt-4 text-[15px] leading-relaxed text-[#d9d4ca]">{narrative.executiveSummary}</p>
              </div>
              <div className="rounded-[20px] border border-white/10 bg-white/5 p-5 backdrop-blur">
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-gold">Next steps</h3>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14px] text-[#ece7dd]">
                  {narrative.nextSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <p className="mt-4 text-[11.5px] text-[#a8a8a8]">
                  {narrative.source === "model" ? "Summary written by AI from verified findings only; figures checked against the data." : "Written by Encircle's built-in analyst from verified findings — no AI API used."}
                </p>
              </div>
            </div>
          </Reveal>
        )}

        <StageNotices view={view} />

        {a.readinessScore != null && (
          <Reveal as="section" aria-label="AI readiness score" className="card-lift flex flex-col items-center gap-5 rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-card sm:flex-row md:p-6">
            <ScoreRing score={a.readinessScore} size={112} label="AI readiness score" />
            <div className="text-center sm:text-left">
              <p className="text-[13px] font-semibold text-secondary">AI readiness score</p>
              <p className="h-section mt-0.5 text-[22px]" style={{ color: scoreColor(a.readinessScore).stroke }}>
                {scoreScale(a.readinessScore).heading}
              </p>
              <p className="mt-1 max-w-2xl text-[14.5px] leading-relaxed text-secondary">{scoreScale(a.readinessScore).summary}</p>
            </div>
          </Reveal>
        )}

        <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat reveal={0} label="Pages read" value={view.pages.length} hint={a.config.maxPages ? `of up to ${a.config.maxPages}` : undefined} />
          <Stat reveal={1} label="Evidence collected" value={view.evidence.length} />
          <Stat reveal={2} label="Technologies confirmed" value={confirmedTech} hint={`${view.technologies.length} detected in total`} />
          <Stat reveal={3} label="AI ideas" value={view.opportunities.length} />
          <Stat reveal={4} label="Ready now" value={ready} />
        </dl>

        {view.opportunities.length > 0 ? (
          <section aria-labelledby="top-opps">
            <SectionTitle id="top-opps" eyebrow="Best ideas first" description="Ideas that are ready now come first, then the priority score. A high score alone never means an idea is ready.">
              Top AI ideas for this client
            </SectionTitle>
            <Card className="mb-4 p-5" reveal={0}>
              <FeasibilityDistribution counts={view.feasibilityCounts} />
            </Card>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {view.opportunities.slice(0, 3).map((o, i) => (
                <OpportunityCard key={o.id} o={o} reportHref={reportHref} reveal={i} />
              ))}
            </div>
            {view.opportunities.length > 3 && (
              <p className="mt-3 text-[14px]">
                <a href={`${reportHref}#opportunities`} className="font-semibold text-gold-text underline-offset-4 hover:underline">
                  See all {view.opportunities.length} opportunities in the full report →
                </a>
              </p>
            )}
          </section>
        ) : (
          view.aiIntegrationAdvisable === false && (
            <Callout tone="info" title="AI integration is not advisable right now">
              {view.overallRationale}
            </Callout>
          )
        )}

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <SectionTitle eyebrow="Business understanding">What the business does</SectionTitle>
            <BusinessOverview view={view} reportHref={reportHref} />
          </Card>
          <Card className="p-6">
            <SectionTitle eyebrow="Technology" description="What the site is built with. Confirmed = clear proof. Likely = one strong sign. Nothing is assumed about internal systems.">
              What the site runs on
            </SectionTitle>
            <TechnologyTable items={view.technologies} reportHref={reportHref} compact />
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <SectionTitle eyebrow="Capabilities">What the site does today</SectionTitle>
            {view.capabilities.length ? (
              <ul className="space-y-2.5 text-[14px]">
                {view.capabilities.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className={c.category === "limitation" ? "text-warning" : "text-ink"}>{c.label}</span>
                    <EvidenceRefs refs={c.refs} base={reportHref} max={2} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-secondary">No interactive capabilities (forms, search, accounts, checkout) were observed on the pages analysed.</p>
            )}
          </Card>
          <Card className="p-6">
            <SectionTitle eyebrow="To ask the client" description="Answers to these turn likely findings into confirmed ones.">
              Open questions
            </SectionTitle>
            {view.questions.length ? (
              <ul className="list-disc space-y-2 pl-5 text-[14px] text-secondary">
                {view.questions.slice(0, 6).map((q) => (
                  <li key={q.id}>
                    <span className="text-ink">{q.question}</span> <span className="text-muted">— {q.why}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-secondary">No open questions were recorded.</p>
            )}
          </Card>
        </div>

        <Card className="p-6">
          <SectionTitle eyebrow="Assessment quality">How much to trust this assessment</SectionTitle>
          <QualityPanel view={view} />
        </Card>
      </div>
    </>
  );
}

function QualityPanel({ view }: { view: Awaited<ReturnType<typeof getAssessmentView>> & object }) {
  const grounding = (view.profile?.grounding ?? {}) as { claims?: number; kept?: number; droppedUncited?: number; weak?: number };
  const opStage = view.stages.find((s) => s.stage === "opportunities")?.stats as { proposed?: number; kept?: number } | undefined;
  const site = view.sources.find((s) => s.kind === "website")?.metadata as { robots?: { found: boolean; disallowedForUs: number }; errors?: unknown[] } | undefined;
  const items: [string, string][] = [
    ["Pages fetched", `${view.pages.length}${site?.errors?.length ? ` (${site.errors.length} failed)` : ""}`],
    ["robots.txt", site?.robots?.found ? `respected (${site.robots.disallowedForUs} page(s) skipped)` : "not present"],
    ["Business claims verified", grounding.claims != null ? `${grounding.kept}/${grounding.claims} kept · ${grounding.droppedUncited} removed for invalid citations · ${grounding.weak} weakly supported` : "AI stage did not run"],
    ["Opportunities kept", opStage?.proposed != null ? `${opStage.kept} of ${opStage.proposed} proposed (others lacked valid evidence)` : "—"],
    ["AI provider", `${view.assessment.config.llmProvider}${view.assessment.config.llmModel !== "none" ? ` · ${view.assessment.config.llmModel}` : ""} · ${view.usage.calls} call(s)`],
    ["Method versions", Object.entries(view.assessment.versions ?? {}).filter(([k]) => ["rules", "rubric", "catalogue"].includes(k)).map(([, v]) => v).join(" · ") || "—"],
  ];
  return (
    <dl className="grid gap-x-8 gap-y-3 text-[14px] md:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="flex flex-col border-b border-divider pb-2 sm:flex-row sm:justify-between sm:gap-4">
          <dt className="font-semibold text-heading">{k}</dt>
          <dd className="text-secondary sm:text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
