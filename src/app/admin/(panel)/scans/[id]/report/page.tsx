import Image from "next/image";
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
import { Badge, ButtonLink, Callout, Card, CertaintyBadge, EvidenceRefs, FEASIBILITY_META, FeasibilityBadge, formatDate, SectionTitle } from "@/components/ui";
import { CATEGORY_BY_ID } from "@/lib/intel/catalogue";
import { RULES_BY_ID } from "@/lib/detect/rules";
import { getAssessmentView, type AssessmentView } from "@/lib/report/queries";

export const metadata = { title: "Full report" };

const SECTIONS = [
  ["executive-summary", "Executive summary"],
  ["business", "Business understanding"],
  ["application", "Existing application overview"],
  ["technology", "Technology assessment"],
  ["capabilities", "Current capability assessment"],
  ["opportunities", "AI opportunity discovery"],
  ["prioritisation", "Opportunity prioritisation"],
  ["feasibility", "Technical feasibility"],
  ["architecture", "Integration architecture"],
  ["data-apis", "Required data & APIs"],
  ["security", "Security & privacy"],
  ["complexity", "Implementation complexity"],
  ["cost", "Cost considerations"],
  ["roadmap", "Recommended roadmap"],
  ["unknowns", "Unknowns & information gaps"],
  ["evidence", "Evidence & sources"],
] as const;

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
  const n = (k: (typeof SECTIONS)[number][0]) => SECTIONS.findIndex(([s]) => s === k) + 1;

  return (
    <div className="grid gap-10 lg:grid-cols-[230px_1fr]">
      <nav aria-label="Report sections" className="no-print hidden lg:block">
        <div className="sticky top-24">
          <p className="eyebrow mb-3">Contents</p>
          <ol className="space-y-1.5 text-[13.5px]">
            {SECTIONS.map(([sid, label], i) => (
              <li key={sid}>
                <a href={`#${sid}`} className="flex gap-2 text-secondary hover:text-ink">
                  <span className="w-5 shrink-0 text-[13px] font-semibold text-secondary">{i + 1}</span>
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </div>
      </nav>

      <article className="min-w-0 space-y-12">
        {/* Cover */}
        <header className="rounded-[var(--radius-lg)] border border-line bg-surface p-7 md:p-10">
          <div className="flex items-start justify-between gap-4">
            <Image src="/brand/encircle-logo.svg" alt="Encircle Technologies" width={130} height={63} unoptimized className="h-11 w-auto" />
            <div className="no-print flex gap-2">
              <PrintButton />
              <ButtonLink href={`/admin/scans/${id}`} variant="ghost">
                Summary
              </ButtonLink>
            </div>
          </div>
          <p className="eyebrow mt-8">AI Integration Readiness Assessment</p>
          <h1 className="h-display mt-2 text-[34px] md:text-[46px]">{businessName ?? a.host}</h1>
          <p className="mt-2 text-[14.5px] text-secondary">{a.targetUrl}</p>
          <dl className="mt-6 grid gap-4 text-[13.5px] sm:grid-cols-4">
            <div>
              <dt className="text-muted">Assessed</dt>
              <dd className="font-semibold text-heading">{formatDate(a.completedAt ?? a.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-muted">Pages analysed</dt>
              <dd className="font-semibold text-heading">{view.pages.length}</dd>
            </div>
            <div>
              <dt className="text-muted">Evidence items</dt>
              <dd className="font-semibold text-heading">{view.evidence.length}</dd>
            </div>
            <div>
              <dt className="text-muted">Status</dt>
              <dd className="font-semibold capitalize text-heading">{a.status}</dd>
            </div>
          </dl>
        </header>

        <Section id="executive-summary" n={n("executive-summary")} title="Executive summary">
          {narrative ? (
            <div className="space-y-4">
              <p className="text-[19px] font-semibold leading-snug text-heading">{narrative.keyMessage}</p>
              <p className="text-[15px] leading-relaxed">{narrative.executiveSummary}</p>
              <div>
                <h3 className="mb-2 font-bold text-heading">Recommended next steps</h3>
                <ol className="list-decimal space-y-1 pl-5">{narrative.nextSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
              </div>
              {narrative.rejectedReason && <p className="text-[12.5px] text-muted">Note: {narrative.rejectedReason} A deterministic summary is shown instead.</p>}
            </div>
          ) : (
            <p>The report narrative was not generated.</p>
          )}
          <div className="mt-4">
            <StageNotices view={view} />
          </div>
        </Section>

        <Section id="business" n={n("business")} title="Business understanding" lead="Derived from public evidence. Every statement links to the evidence it rests on; statements that could not be cited were removed.">
          <BusinessOverview view={view} reportHref="" full />
        </Section>

        <Section id="application" n={n("application")} title="Existing application overview">
          <ApplicationOverview view={view} />
        </Section>

        <Section id="technology" n={n("technology")} title="Technology assessment" lead="Deterministic fingerprinting of public responses (headers, cookies, scripts, markup). A detected technology is not a confirmed internal architecture.">
          <TechnologyTable items={view.technologies} reportHref="" />
          <CertaintyLegend />
        </Section>

        <Section id="capabilities" n={n("capabilities")} title="Current capability assessment">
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
            <p>No interactive capabilities were observed on the analysed pages.</p>
          )}
        </Section>

        <Section id="opportunities" n={n("opportunities")} title="AI opportunity discovery" lead="Opportunities are limited to a fixed capability catalogue and must cite evidence. Categories that do not fit are rejected with a reason.">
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
            <Callout tone="info">No opportunity met the evidence threshold.</Callout>
          )}
          {view.notRecommended.length > 0 && (
            <details className="rounded-[var(--radius-md)] border border-line bg-surface-warm px-4 py-3">
              <summary className="cursor-pointer font-semibold text-heading">Considered and not recommended ({view.notRecommended.length})</summary>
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

        <Section id="prioritisation" n={n("prioritisation")} title="Opportunity prioritisation" lead="Ranked by feasibility class first, then by a weighted score computed in code from explained ratings (rubric shown per opportunity).">
          {ops.length ? (
            <>
              <FeasibilityDistribution counts={view.feasibilityCounts} />
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-[13.5px]">
                  <thead className="text-[12px] text-secondary">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-2 pr-3 font-semibold">#</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Opportunity</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Feasibility</th>
                      <th scope="col" className="py-2 text-right font-semibold">Priority score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {ops.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2.5 pr-3 font-semibold tabular-nums">{o.rank}</td>
                        <td className="py-2.5 pr-3 font-semibold text-heading">{o.title}</td>
                        <td className="py-2.5 pr-3"><FeasibilityBadge feasibility={o.feasibility} /></td>
                        <td className="py-2.5 text-right font-semibold tabular-nums">{o.priorityScore ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p>Nothing to prioritise.</p>
          )}
        </Section>

        <Section id="feasibility" n={n("feasibility")} title="Technical feasibility — opportunity details">
          <div className="space-y-5">{ops.length ? ops.map((o) => <OpportunityDetail key={o.id} o={o} />) : <p>No opportunities to detail.</p>}</div>
        </Section>

        <Section id="architecture" n={n("architecture")} title="Integration architecture suggestions">
          <Architecture view={view} />
        </Section>

        <Section id="data-apis" n={n("data-apis")} title="Required data & APIs">
          <Aggregated ops={ops} pick={(d) => d.requiredData} title="Data" />
          <Aggregated ops={ops} pick={(d) => d.requiredIntegrations} title="APIs & integrations" />
        </Section>

        <Section id="security" n={n("security")} title="Security & privacy considerations">
          <Security view={view} />
        </Section>

        <Section id="complexity" n={n("complexity")} title="Estimated implementation complexity" lead="Relative sizing only (small / medium / large). Effort in days or cost requires a scoping session with access to the systems involved.">
          <RatingTable ops={ops} cols={[["implementationEffort", "Effort"], ["integrationComplexity", "Integration complexity"], ["operationalRisk", "Operational risk"]]} />
        </Section>

        <Section id="cost" n={n("cost")} title="Cost considerations & assumptions">
          <RatingTable ops={ops} cols={[["runningCost", "Expected running cost"], ["dataReadiness", "Data readiness"]]} />
          <ul className="mt-4 list-disc space-y-1 pl-5 text-[14px]">
            <li>Running cost ratings reflect usage-driven AI model and hosting costs relative to each other — no prices are estimated from public evidence.</li>
            <li>Costs depend on traffic/volume, model choice and data preparation effort, which are not visible publicly.</li>
            <li>Opportunities reusing the existing platform&rsquo;s APIs avoid rebuild cost; any change to the core platform is called out in dependencies.</li>
          </ul>
        </Section>

        <Section id="roadmap" n={n("roadmap")} title="Recommended implementation roadmap">
          <Roadmap view={view} />
        </Section>

        <Section id="unknowns" n={n("unknowns")} title="Unknowns & information gaps">
          <Unknowns view={view} />
        </Section>

        <Section id="evidence" n={n("evidence")} title="Evidence & sources" lead="Every evidence reference in this report resolves here. Website content is reproduced as plain text; confidential document excerpts are hidden.">
          <details className="mb-5 rounded-[var(--radius-md)] border border-line px-4 py-3">
            <summary className="cursor-pointer font-semibold text-heading">Pages analysed ({view.pages.length})</summary>
            <ul className="mt-3 space-y-1 font-mono text-[12px] text-secondary">
              {view.pages.map((p) => (
                <li key={p.id} className="break-all">
                  [{p.pageType}] {p.url} {p.httpStatus !== 200 && <Badge tone="warning">HTTP {p.httpStatus}</Badge>} {p.truncated && <Badge tone="warning">truncated</Badge>}
                </li>
              ))}
            </ul>
          </details>
          <EvidenceAppendix evidence={view.evidence} />
          <h3 className="mb-2 mt-6 font-bold text-heading">Method & versions</h3>
          <p className="font-mono text-[12px] text-secondary">
            {Object.entries(a.versions ?? {}).map(([k, v]) => `${k}: ${v}`).join(" · ") || "—"}
          </p>
        </Section>
      </article>
    </div>
  );
}

function Section({ id, n, title, lead, children }: { id: string; n: number; title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="print-break text-[14.5px] text-secondary">
      <SectionTitle id={id} eyebrow={`Section ${n}`} description={lead}>
        {title}
      </SectionTitle>
      <Card className="p-6">{children}</Card>
    </section>
  );
}

function CertaintyLegend() {
  return (
    <p className="mt-4 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
      <CertaintyBadge certainty="confirmed" /> decisive or 2+ independent signals · <CertaintyBadge certainty="inferred" /> one strong signal or implied ·{" "}
      <CertaintyBadge certainty="possible" /> weak signals only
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
          ? <>The site runs on <strong className="text-heading">{platforms.map((p) => p.label).join(", ")}</strong> (see certainty in Section 4).</>
          : "The underlying platform could not be identified from public signals; it may be custom-built or masked by a proxy."}
      </p>
      <div>
        <h3 className="mb-2 font-bold text-heading">Pages analysed by type</h3>
        <div className="flex flex-wrap gap-2">
          {[...byType.entries()].sort((x, y) => y[1] - x[1]).map(([t, c]) => (
            <Badge key={t}>{t.replace(/_/g, " ")} · {c}</Badge>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-muted">Only public pages were analysed. Back-office systems, databases and internal workflows are not visible and are listed as unknowns where they matter.</p>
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
          <h3 className="mb-2 font-bold text-heading">Integration surfaces of the detected stack</h3>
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
          <h3 className="mb-2 font-bold text-heading">Where each opportunity connects</h3>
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
          <h3 className="mb-2 font-bold text-heading">Per opportunity</h3>
          <ul className="space-y-1.5">
            {view.opportunities.map((o) => (
              <li key={o.id}>
                <strong className="text-heading">{o.title}</strong> <Badge tone="neutral">privacy exposure: {oppData(o).assessment.privacySensitivity?.rating}</Badge>
                <span className="block text-[13.5px]">{oppData(o).securityPrivacy}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function RatingTable({ ops, cols }: { ops: AssessmentView["opportunities"]; cols: [string, string][] }) {
  if (!ops.length) return <p>No opportunities.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-[13.5px]">
        <thead className="text-[12px] text-secondary">
          <tr className="border-b border-line">
            <th scope="col" className="py-2 pr-3 font-semibold">Opportunity</th>
            {cols.map(([, l]) => <th key={l} scope="col" className="py-2 pr-3 font-semibold">{l}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-divider align-top">
          {ops.map((o) => {
            const asmt = oppData(o).assessment;
            return (
              <tr key={o.id}>
                <td className="py-2.5 pr-3 font-semibold text-heading">{o.title}</td>
                {cols.map(([k]) => (
                  <td key={k} className="py-2.5 pr-3">
                    <span className="capitalize text-ink">{asmt[k]?.rating}</span>
                    <span className="block text-[12.5px] text-muted">{asmt[k]?.reason}</span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Roadmap({ view }: { view: AssessmentView }) {
  const phases: { title: string; feas: string; note: string }[] = [
    { title: "Phase 1 — Quick wins", feas: "ready", note: "Integration surface confirmed and data available. Start here." },
    { title: "Phase 2 — After prerequisites", feas: "with_prerequisites", note: "Put the listed dependencies in place first." },
    { title: "Phase 3 — Discovery first", feas: "needs_discovery", note: "Answer the open questions before committing." },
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
        <h3 className="mb-2 font-bold text-heading">About specific opportunities</h3>
        {fromOps.length ? <ul className="list-disc space-y-1.5 pl-5">{fromOps.map((x, i) => <li key={i}><span className="text-ink">{x.q}</span> <span className="text-muted">({x.o})</span></li>)}</ul> : <p className="text-muted">None recorded.</p>}
      </div>
      <div>
        <h3 className="mb-2 font-bold text-heading">Limits of this assessment</h3>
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
