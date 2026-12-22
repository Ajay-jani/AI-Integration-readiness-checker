import Image from "next/image";
import { CalendarIcon, ChevronIcon, FileIcon, GlobeIcon, GridIcon, LayersIcon, SearchIcon, SparkIcon } from "@/components/icons";
import { Aura, CountUp, Reveal } from "@/components/motion";
import { ReportNav, type Chapter } from "@/components/report-nav";
import { ScoreRing } from "@/components/score-ring";
import { scoreColor, scoreScale } from "@/lib/report/plain";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { PrintButton } from "@/components/print-button";
import {
  BusinessOverview,
  EvidenceAppendix,
  FeasibilityDistribution,
  OpportunityDetail,
  oppData,
  StageNotices,
  TechnologyTable,
} from "@/components/report-blocks";
import { Badge, ButtonLink, Callout, Card, CertaintyBadge, EvidenceRefs, FEASIBILITY_META, FeasibilityBadge, formatDate, ScoreBar, StatusBadge } from "@/components/ui";
import { CATEGORY_BY_ID } from "@/lib/intel/catalogue";
import { RULES_BY_ID } from "@/lib/detect/rules";
import { getAssessmentView, type AssessmentView } from "@/lib/report/queries";

export const metadata = { title: "Full report" };

const CHAPTERS: Chapter[] = [
  { title: "Start here", icon: "start", items: [{ id: "executive-summary", label: "The short version" }, { id: "business", label: "About the business" }] },
  { title: "The website today", icon: "site", items: [{ id: "application", label: "What we looked at" }, { id: "technology", label: "What it is built with" }, { id: "capabilities", label: "What it can do now" }] },
  { title: "AI ideas", icon: "ideas", items: [{ id: "opportunities", label: "Ideas that fit" }, { id: "prioritisation", label: "Which idea comes first" }, { id: "feasibility", label: "Each idea in detail" }] },
  {
    title: "How to build it",
    icon: "build",
    items: [
      { id: "architecture", label: "How it connects" },
      { id: "data-apis", label: "Data and access needed" },
      { id: "security", label: "Security and privacy" },
      { id: "complexity", label: "How much work it is" },
      { id: "cost", label: "What affects the cost" },
      { id: "roadmap", label: "Step-by-step plan" },
    ],
  },
  { title: "Check the facts", icon: "proof", items: [{ id: "unknowns", label: "What we still need to know" }, { id: "evidence", label: "Where every fact came from" }] },
];
const SECTIONS = CHAPTERS.flatMap((c) => c.items.map((i) => ({ ...i, chapter: c.title })));

export default function ReportPage({ params }: PageProps<"/admin/scans/[id]/report">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-[var(--radius-lg)] bg-surface" aria-label="Loading report" />}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const view = await getAssessmentView(id);
  if (!view) notFound();
  const a = view.assessment;
  if (a.status === "queued" || a.status === "running") {
    return (
      <Callout tone="info" title="This assessment is still running">
        The full report becomes available when analysis finishes. <a className="underline" href={`/admin/scans/${id}`}>View progress</a>.
      </Callout>
    );
  }
  const narrative = view.report?.narrative as { executiveSummary: string; keyMessage: string; nextSteps: string[]; source: string; rejectedReason?: string } | undefined;
  const businessName = (view.profile?.data as { businessName?: string | null } | undefined)?.businessName;
  const ops = view.opportunities;

  return (
    <div className="grid gap-8 lg:grid-cols-[288px_minmax(0,1fr)] lg:gap-10">
      <ReportNav chapters={CHAPTERS} />

      <article className="min-w-0 space-y-14 pb-20 lg:pb-0">
        {/* Cover */}
        <header className="panel-warm aura-host p-6 md:p-10">
          <Aura opacity={0.45} />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Image src="/brand/encircle-logo.svg" alt="Encircle Technologies" width={130} height={63} unoptimized className="h-11 w-auto" />
            <div className="no-print flex flex-wrap gap-3">
              <ButtonLink href={`/admin/scans/${id}`} variant="secondary">
                <GridIcon />
                Quick overview
              </ButtonLink>
              <PrintButton />
            </div>
          </div>
          <div className="mt-9 flex flex-col gap-7 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="eyebrow">AI readiness report</p>
              <h1 className="h-display mt-3 break-words text-[34px] md:text-[44px]">{businessName ?? a.host}</h1>
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px] text-secondary">
                <a href={a.targetUrl} target="_blank" rel="noopener noreferrer" className="break-all underline decoration-gold underline-offset-4 hover:text-heading">
                  {a.targetUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")} ↗
                </a>
                {a.status !== "completed" && <StatusBadge status={a.status} />}
              </p>
            </div>
            {a.readinessScore != null && (
              <div className="flex shrink-0 flex-col items-center gap-2">
                <ScoreRing score={a.readinessScore} size={136} />
                <p className="text-[20px] font-bold tracking-[-0.02em]" style={{ color: scoreColor(a.readinessScore).stroke }}>{scoreScale(a.readinessScore).heading}</p>
              </div>
            )}
          </div>
          <dl className="mt-8 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <CoverFact icon={<CalendarIcon />} label="Scanned on" i={0}>
              <span className="block text-[16px] leading-snug tracking-normal">{formatDate(a.completedAt ?? a.createdAt).replace(",", " at")}</span>
            </CoverFact>
            <CoverFact icon={<FileIcon />} label={view.pages.length === 1 ? "Page read" : "Pages read"} i={1}><CountUp value={view.pages.length} /></CoverFact>
            <CoverFact icon={<SearchIcon />} label="Sources saved" i={2}><CountUp value={view.evidence.length} /></CoverFact>
            <CoverFact icon={<SparkIcon />} label="AI ideas found" i={3}><CountUp value={ops.length} /></CoverFact>
          </dl>
        </header>

        <Section id="executive-summary">
          {narrative ? (
            <div className="space-y-6">
              <div className="panel-dark aura-host overflow-hidden p-6 md:p-8">
                <Aura opacity={0.35} />
                <p className="eyebrow-pill">Our recommendation</p>
                <p className="h-section mt-4 text-[23px] !text-white md:text-[27px]">{narrative.keyMessage}</p>
                {ops[0] && <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-[#e4dfd5]">{oppData(ops[0]).expectedBenefit}</p>}
              </div>
              <AtAGlance view={view} />
              <div>
                <h3 className="mb-4 text-[17px] font-bold text-heading">What to do next</h3>
                <ol className="grid gap-3 md:grid-cols-3">
                  {narrative.nextSteps.map((s, i) => (
                    <Reveal as="li" key={i} r={i} className="ec-card card-lift p-5">
                      <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-gold text-[14px] font-extrabold text-brand-ink">{i + 1}</span>
                      <p className="mt-3 text-[15px] leading-relaxed text-ink">{s}</p>
                    </Reveal>
                  ))}
                </ol>
              </div>
              <details className="fold rounded-[16px] border border-line bg-surface px-5 py-4">
                <summary className="flex items-center gap-2 text-[15px] font-semibold text-heading">
                  <ChevronIcon size={16} className="chev text-gold-hover" />
                  Read the full summary
                </summary>
                <p className="mt-3 max-w-[70ch] text-[16px] leading-[1.75] text-ink">{narrative.executiveSummary}</p>
                {narrative.rejectedReason && <p className="mt-3 text-[13.5px] text-secondary">Note: {narrative.rejectedReason} Our built-in summary is shown instead.</p>}
              </details>
            </div>
          ) : (
            <p>The summary was not created for this scan.</p>
          )}
          <div className="mt-4">
            <StageNotices view={view} />
          </div>
        </Section>

        <Section id="business" lead="Taken from the public pages. Press “sources” to see where each fact came from. Anything we could not back up was removed.">
          <BusinessOverview view={view} reportHref="" full />
        </Section>

        <Section id="application">
          <ApplicationOverview view={view} />
        </Section>

        <Section id="technology" lead="Tools we could recognise from the outside. Systems used behind the scenes are not visible to us.">
          <TechnologyTable items={view.technologies} reportHref="" />
          <CertaintyLegend />
        </Section>

        <Section id="capabilities">
          {view.capabilities.length ? (
            <ul className="divide-y divide-divider">
              {view.capabilities.map((c) => (
                <li key={c.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="font-semibold text-heading">{c.label}</span> <CertaintyBadge certainty={c.certainty} />
                    {c.limitations && <p className="text-[12.5px] text-muted">{c.limitations}</p>}
                  </div>
                  <EvidenceRefs refs={c.refs} />
                </li>
              ))}
            </ul>
          ) : (
            <p>We saw no forms, search, accounts or checkout on the pages we read.</p>
          )}
        </Section>

        <Section id="opportunities" lead="Only ideas from our proven list that match something we saw on the site.">
          {view.overallRationale && <p className="mb-4">{view.overallRationale}</p>}
          {ops.length ? (
            <ul className="mb-4 list-disc space-y-1 pl-5">
              {ops.map((o) => (
                <li key={o.id}>
                  <a href={`#opp-${o.id}`} className="font-semibold text-heading underline-offset-4 hover:underline">{o.title}</a> <span className="text-muted">({CATEGORY_BY_ID.get(o.categoryId)?.name})</span>
                </li>
              ))}
            </ul>
          ) : (
            <Callout tone="info">No idea had enough proof behind it.</Callout>
          )}
          {view.notRecommended.length > 0 && (
            <details className="rounded-[var(--radius-md)] border border-line bg-surface-warm px-4 py-3">
              <summary className="cursor-pointer font-semibold text-heading">Ideas we looked at and left out ({view.notRecommended.length})</summary>
              <ul className="mt-3 space-y-1.5 text-[14px]">
                {view.notRecommended.map((r, i) => (
                  <li key={i}>
                    <strong className="text-heading">{CATEGORY_BY_ID.get(r.categoryId)?.name ?? r.categoryId}:</strong> {r.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Section>

        <Section id="prioritisation" lead="Ideas that can start now come first. After that, the higher score wins.">
          {ops.length ? (
            <>
              <FeasibilityDistribution counts={view.feasibilityCounts} />
              <ol className="mt-6 space-y-3">
                {ops.map((o) => (
                  <li key={o.id} className="grid items-center gap-x-5 gap-y-3 rounded-[16px] border border-line p-4 sm:grid-cols-[44px_minmax(0,1fr)_190px]">
                    <span aria-hidden className={`grid h-11 w-11 place-items-center rounded-full text-[17px] font-extrabold ${o.rank === 1 ? "bg-gold text-brand-ink" : "bg-gold-wash text-heading"}`}>{o.rank ?? "–"}</span>
                    <div>
                      <a href={`#opp-${o.id}`} className="text-[16px] font-bold text-heading underline-offset-4 hover:underline">{o.title}</a>
                      <div className="mt-1.5"><FeasibilityBadge feasibility={o.feasibility} /></div>
                    </div>
                    <ScoreBar value={o.priorityScore} label="priority score" />
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p>No ideas to rank.</p>
          )}
        </Section>

        <Section id="feasibility">
          <div className="space-y-5">{ops.length ? ops.map((o) => <OpportunityDetail key={o.id} o={o} />) : <p>No opportunities to detail.</p>}</div>
        </Section>

        <Section id="architecture">
          <Architecture view={view} />
        </Section>

        <Section id="data-apis">
          <Aggregated ops={ops} pick={(d) => d.requiredData} title="Data" />
          <Aggregated ops={ops} pick={(d) => d.requiredIntegrations} title="Connections and access" />
        </Section>

        <Section id="security">
          <Security view={view} />
        </Section>

        <Section id="complexity" lead="A rough size only. Days and prices need a short scoping call and access to the systems.">
          <RatingTable ops={ops} cols={[["implementationEffort", "Work needed"], ["integrationComplexity", "How hard to connect"], ["operationalRisk", "Risk"]]} />
        </Section>

        <Section id="cost">
          <RatingTable ops={ops} cols={[["runningCost", "Monthly running cost"], ["dataReadiness", "Is the data ready"]]} />
          <ul className="mt-4 list-disc space-y-1 pl-5 text-[14px]">
            <li>Running cost ratings reflect usage-driven AI model and hosting costs relative to each other — no prices are estimated from public evidence.</li>
            <li>Costs depend on traffic/volume, model choice and data preparation effort, which are not visible publicly.</li>
            <li>Opportunities reusing the existing platform&rsquo;s APIs avoid rebuild cost; any change to the core platform is called out in dependencies.</li>
          </ul>
        </Section>

        <Section id="roadmap">
          <Roadmap view={view} />
        </Section>

        <Section id="unknowns">
          <Unknowns view={view} />
        </Section>

        <Section id="evidence" lead="Each source has a number, such as E12. Search them, or choose a type.">
          <EvidenceAppendix evidence={view.evidence} />
          <details className="fold mt-5 rounded-[14px] border border-line px-4 py-3.5">
            <summary className="flex items-center gap-2 text-[15px] font-semibold text-heading">
              <ChevronIcon size={16} className="chev text-gold-hover" />
              Pages we read ({view.pages.length})
            </summary>
            <ul className="mt-3 divide-y divide-divider text-[14.5px]">
              {view.pages.map((p) => (
                <li key={p.id} className="py-2.5">
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-heading underline decoration-gold underline-offset-4">{p.title || p.url}</a>{" "}
                  {p.httpStatus !== 200 && <Badge tone="warning">Page answered with code {p.httpStatus}</Badge>} {p.truncated && <Badge tone="warning">Only the first part was read</Badge>}
                  <span className="block break-all text-[13px] text-secondary">{p.url}</span>
                </li>
              ))}
            </ul>
          </details>
          <HowMade versions={(a.versions ?? {}) as Record<string, string>} />
        </Section>
      </article>
    </div>
  );
}

function Section({ id, lead, children }: { id: string; lead?: string; children: React.ReactNode }) {
  const n = SECTIONS.findIndex((x) => x.id === id);
  const s = SECTIONS[n];
  return (
    <section aria-labelledby={id} className="print-break text-[15px] leading-relaxed text-ink">
      <Reveal className="mb-5 flex items-start gap-4">
        <span aria-hidden className="sec-num">{n + 1}</span>
        <div>
          <p className="text-[13.5px] font-semibold text-secondary">{s.chapter}</p>
          <h2 id={id} className="h-section scroll-mt-32 text-[26px] md:text-[30px]">{s.label}</h2>
          {lead && <p className="mt-2 max-w-[68ch] text-[15.5px] text-secondary">{lead}</p>}
        </div>
      </Reveal>
      <Card className="p-5 md:p-7">{children}</Card>
    </section>
  );
}

function CoverFact({ icon, label, i, children }: { icon: React.ReactNode; label: string; i: number; children: React.ReactNode }) {
  return (
    <Reveal r={i} className="card-lift rounded-[18px] border border-[#f1dfb5] bg-white/85 p-4">
      <dt className="flex items-center gap-2.5 text-[13.5px] font-medium leading-tight text-secondary">
        <span aria-hidden className="ec-tile ec-icon shrink-0">{icon}</span>
        {label}
      </dt>
      <dd className="mt-3 text-[26px] font-extrabold leading-tight tabular-nums tracking-[-0.02em] text-heading">{children}</dd>
    </Reveal>
  );
}

/** The long summary paragraph as three facts, read straight from the findings. */
function AtAGlance({ view }: { view: AssessmentView }) {
  const p = view.profile?.data as { industry?: { value: string } | null } | undefined;
  const tech = view.technologies.filter((t) => t.certainty === "confirmed");
  const ready = view.opportunities.filter((o) => o.feasibility === "ready").length;
  const items = [
    { icon: <GlobeIcon />, label: "The business", href: "#business", big: p?.industry?.value ?? "Not clear yet", small: `${view.questions.length} question${view.questions.length === 1 ? "" : "s"} to ask the client` },
    { icon: <LayersIcon />, label: "Confirmed tools", href: "#technology", big: `${tech.length} found`, small: tech.slice(0, 4).map((t) => t.label).join(", ") || "None could be confirmed" },
    { icon: <SparkIcon />, label: "AI ideas", href: "#opportunities", big: `${view.opportunities.length} that fit`, small: `${ready} can start now` },
  ];
  return (
    <ul className="grid gap-3 md:grid-cols-3">
      {items.map((x, i) => (
        <Reveal as="li" key={x.label} r={i}>
          <a href={x.href} className="card-lift block h-full rounded-[18px] border border-line bg-surface p-5">
            <span className="flex items-center gap-2.5 text-[14px] font-medium text-secondary">
              <span aria-hidden className="ec-tile ec-icon shrink-0">{x.icon}</span>
              {x.label}
            </span>
            <span className="mt-3 block text-[20px] font-bold leading-snug text-heading">{x.big}</span>
            <span className="mt-1 block text-[14.5px] text-secondary">{x.small}</span>
          </a>
        </Reveal>
      ))}
    </ul>
  );
}

/** What produced this report, in words. Raw version codes stay available for the developers. */
function HowMade({ versions }: { versions: Record<string, string> }) {
  const chain = (versions.provider ?? "").split(" → ").filter((x) => x && !x.startsWith("none"));
  const steps: [string, string][] = [
    ["Finding the technology", "Fixed checks. No AI."],
    ["Understanding the business", versions.aiStages?.includes("business") && chain.length ? "Our own rules, with help from AI." : "Our own rules. No AI."],
    ["Choosing the ideas", chain.length ? "AI could help here. Every claim was checked against the sources." : "Our own rules. No AI."],
    ["All scores", "Worked out by fixed rules, never by AI."],
  ];
  return (
    <div className="mt-8">
      <h3 className="text-[17px] font-bold text-heading">How this report was made</h3>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {steps.map(([k, v]) => (
          <div key={k} className="rounded-[14px] bg-surface-warm px-4 py-3.5">
            <dt className="text-[15px] font-semibold text-heading">{k}</dt>
            <dd className="text-[14.5px] text-secondary">{v}</dd>
          </div>
        ))}
      </dl>
      {Object.keys(versions).length > 0 && (
        <details className="fold no-print mt-3 px-1 text-[13.5px] text-secondary">
          <summary className="flex items-center gap-2 font-semibold text-heading">
            <ChevronIcon size={15} className="chev text-gold-hover" />
            Version numbers (for developers)
          </summary>
          <dl className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
            {Object.entries(versions).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-semibold text-heading">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}

function CertaintyLegend() {
  return (
    <p className="mt-4 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
      <CertaintyBadge certainty="confirmed" /> clear proof · <CertaintyBadge certainty="inferred" /> one strong sign ·{" "}
      <CertaintyBadge certainty="possible" /> weak signs only, ask the client
    </p>
  );
}

function ApplicationOverview({ view }: { view: AssessmentView }) {
  const byType = new Map<string, number>();
  view.pages.forEach((p) => byType.set(p.pageType, (byType.get(p.pageType) ?? 0) + 1));
  const platforms = view.technologies.filter((t) => ["cms", "ecommerce", "framework", "headless_cms"].includes(t.category) && t.certainty !== "possible");
  return (
    <div className="space-y-4">
      <p>
        {platforms.length
          ? <>The site runs on <strong className="text-heading">{platforms.map((p) => p.label).join(", ")}</strong> (section 4 shows how sure we are).</>
          : "We could not tell which platform the site runs on. It may be custom-built."}
      </p>
      <div>
        <h3 className="mb-2 font-bold text-heading">Kinds of pages we read</h3>
        <div className="flex flex-wrap gap-2">
          {[...byType.entries()].sort((x, y) => y[1] - x[1]).map(([t, c]) => (
            <Badge key={t}>{t.replace(/_/g, " ")} · {c}</Badge>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-muted">We only read public pages. Office systems and databases are not visible to us, so they are listed as questions where they matter.</p>
    </div>
  );
}

function Architecture({ view }: { view: AssessmentView }) {
  const surfaces = view.technologies.filter((t) => t.certainty !== "possible" && RULES_BY_ID.get(t.key)?.integration);
  return (
    <div className="space-y-4">
      <p>
        Encircle&rsquo;s standard pattern is to add AI as a <strong className="text-heading">separate, secure service</strong> that connects to the existing system through its
        official extension points — so the current website or application keeps running unchanged.
      </p>
      {surfaces.length ? (
        <div>
          <h3 className="mb-2 font-bold text-heading">Ways to connect to the tools we found</h3>
          <ul className="space-y-2">
            {surfaces.map((t) => (
              <li key={t.id}>
                <strong className="text-heading">{t.label}</strong> <CertaintyBadge certainty={t.certainty} />
                <span className="block text-[13.5px]">{RULES_BY_ID.get(t.key)!.integration}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12.5px] text-muted">These are documented capabilities of each platform, not a statement about how this site&rsquo;s account is configured.</p>
        </div>
      ) : (
        <Callout tone="warning">No platform with a documented integration surface was confirmed. Integration options depend on access to the application or its hosting.</Callout>
      )}
      {view.opportunities.length > 0 && (
        <div>
          <h3 className="mb-2 font-bold text-heading">Where each idea connects</h3>
          <ul className="space-y-1.5">
            {view.opportunities.map((o) => (
              <li key={o.id}>
                <strong className="text-heading">{o.title}:</strong> {oppData(o).integrationPoint}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Aggregated({ ops, pick, title }: { ops: AssessmentView["opportunities"]; pick: (d: ReturnType<typeof oppData>) => string[]; title: string }) {
  const map = new Map<string, string[]>();
  ops.forEach((o) => pick(oppData(o)).forEach((x) => map.set(x, [...(map.get(x) ?? []), o.title])));
  return (
    <div className="mb-5">
      <h3 className="mb-2 font-bold text-heading">{title}</h3>
      {map.size ? (
        <ul className="space-y-1.5">
          {[...map.entries()].map(([k, v]) => (
            <li key={k}>
              {k} <span className="text-[12.5px] text-muted">— needed by {v.join(", ")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">None identified.</p>
      )}
    </div>
  );
}

function Security({ view }: { view: AssessmentView }) {
  const caps = new Set(view.capabilities.map((c) => c.key));
  const general: string[] = [];
  if (caps.has("lead_capture_forms") || caps.has("document_intake")) general.push("Forms collect personal data: AI processing of submissions needs a lawful basis, retention limits and a data-processing agreement with the AI provider.");
  if (caps.has("customer_accounts")) general.push("Customer accounts exist: any assistant acting on account data must use the customer's own session/permissions, never a shared admin key.");
  if (view.technologies.some((t) => t.category === "payments")) general.push("Payments are processed: keep AI features out of payment flows and card data entirely (PCI scope).");
  general.push("All AI features should treat user and website content as untrusted (prompt-injection safeguards, output filtering, human review for actions).");
  return (
    <div className="space-y-4">
      <ul className="list-disc space-y-1.5 pl-5">{general.map((g, i) => <li key={i}>{g}</li>)}</ul>
      {view.opportunities.length > 0 && (
        <div>
          <h3 className="mb-2 font-bold text-heading">For each idea</h3>
          <ul className="space-y-1.5">
            {view.opportunities.map((o) => (
              <li key={o.id}>
                <strong className="text-heading">{o.title}</strong> <Badge tone="neutral">private data involved: {oppData(o).assessment.privacySensitivity?.rating}</Badge>
                <span className="block text-[13.5px]">{oppData(o).securityPrivacy}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const LEVEL: Record<string, number> = { low: 1, small: 1, medium: 2, high: 3, large: 3 };

function RatingTable({ ops, cols }: { ops: AssessmentView["opportunities"]; cols: [string, string][] }) {
  if (!ops.length) return <p>No ideas to compare.</p>;
  return (
    <ul className="space-y-4">
      {ops.map((o) => {
        const asmt = oppData(o).assessment;
        return (
          <li key={o.id} className="avoid-break rounded-[16px] border border-line p-5">
            <h3 className="text-[16.5px] font-bold text-heading">{o.title}</h3>
            <dl className={`mt-4 grid gap-5 ${cols.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
              {cols.map(([k, label]) => (
                <div key={k}>
                  <dt className="text-[14px] text-secondary">{label}</dt>
                  <dd>
                    <span className="flex items-center gap-3">
                      <strong className="text-[16px] capitalize text-heading">{asmt[k]?.rating ?? "Not rated"}</strong>
                      <span aria-hidden className="flex w-20 gap-1">
                        {[1, 2, 3].map((n) => <i key={n} className={`h-2 flex-1 rounded-full ${n <= (LEVEL[asmt[k]?.rating] ?? 0) ? "bg-gold" : "bg-surface-sunken"}`} />)}
                      </span>
                    </span>
                    <span className="mt-1 block text-[14px] text-secondary">{asmt[k]?.reason}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

function Roadmap({ view }: { view: AssessmentView }) {
  const phases: { title: string; feas: string; note: string }[] = [
    { title: "Step 1: Quick wins", feas: "ready", note: "Easy to connect and the data is there. Start here." },
    { title: "Step 2: After some groundwork", feas: "with_prerequisites", note: "Get these things in place first." },
    { title: "Step 3: Find out more first", feas: "needs_discovery", note: "Answer the open questions before committing." },
  ];
  const rejected = view.opportunities.filter((o) => o.feasibility === "not_recommended");
  if (!view.opportunities.length) return <p>No roadmap: no opportunity met the evidence threshold. Start by answering the open questions in Section 15.</p>;
  return (
    <div className="space-y-5">
      {phases.map((p) => {
        const items = view.opportunities.filter((o) => o.feasibility === p.feas);
        if (!items.length) return null;
        return (
          <div key={p.feas} className="avoid-break border-l-2 border-gold pl-4">
            <h3 className="font-bold text-heading">{p.title}</h3>
            <p className="text-[13px] text-muted">{p.note}</p>
            <ul className="mt-2 space-y-2">
              {items.map((o) => {
                const d = oppData(o);
                const pre = p.feas === "with_prerequisites" ? d.dependencies : p.feas === "needs_discovery" ? d.openQuestions : [];
                return (
                  <li key={o.id}>
                    <a href={`#opp-${o.id}`} className="font-semibold text-heading underline-offset-4 hover:underline">{o.title}</a>
                    {pre.length > 0 && <ul className="mt-1 list-disc pl-5 text-[13.5px]">{pre.map((x, i) => <li key={i}>{x}</li>)}</ul>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {rejected.length > 0 && (
        <p className="text-[13.5px]">
          <strong className="text-heading">{FEASIBILITY_META.not_recommended.label}:</strong> {rejected.map((o) => o.title).join(", ")}.
        </p>
      )}
    </div>
  );
}

function Unknowns({ view }: { view: AssessmentView }) {
  const fromOps = view.opportunities.flatMap((o) => oppData(o).openQuestions.map((q) => ({ q, o: o.title })));
  const limits = [...view.technologies, ...view.capabilities].filter((f) => f.category === "limitation");
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 font-bold text-heading">About the business</h3>
        {view.questions.length ? <ul className="list-disc space-y-1.5 pl-5">{view.questions.map((q) => <li key={q.id}><span className="text-ink">{q.question}</span> — {q.why}</li>)}</ul> : <p className="text-muted">None recorded.</p>}
      </div>
      <div>
        <h3 className="mb-2 font-bold text-heading">About each idea</h3>
        {fromOps.length ? <ul className="list-disc space-y-1.5 pl-5">{fromOps.map((x, i) => <li key={i}><span className="text-ink">{x.q}</span> <span className="text-muted">({x.o})</span></li>)}</ul> : <p className="text-muted">None recorded.</p>}
      </div>
      <div>
        <h3 className="mb-2 font-bold text-heading">Limits of this scan</h3>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Only publicly accessible pages were analysed ({view.pages.length} pages, robots.txt respected). Internal systems, data and processes are not visible.</li>
          <li>Pages were read without running their scripts; content that only appears after JavaScript runs may be missed.</li>
          {limits.map((l) => <li key={l.id}>{l.label}: {l.limitations}</li>)}
          <li>AI-generated statements were citation-checked automatically; a check confirms a citation exists and overlaps, not that the claim is true.</li>
        </ul>
      </div>
    </div>
  );
}
