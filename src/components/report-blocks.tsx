import Link from "next/link";
import { CATEGORY_BY_ID } from "@/lib/intel/catalogue";
import type { AssessmentView } from "@/lib/report/queries";
import { Badge, Callout, Card, CertaintyBadge, cx, EvidenceRefs, FEASIBILITY_META, FeasibilityBadge, ScoreBar } from "./ui";

/** Report building blocks shared by the summary and the full report. All values come from the assessment record. */

type Opp = AssessmentView["opportunities"][number];
type OppData = {
  categoryId: string;
  businessProblem: string;
  currentProcess: string;
  proposedCapability: string;
  howItWorks: string;
  integrationPoint: string;
  requiredData: string[];
  requiredIntegrations: string[];
  dependencies: string[];
  expectedBenefit: string;
  securityPrivacy: string;
  limitations: string;
  openQuestions: string[];
  assessment: Record<string, { rating: string; reason: string }>;
};
type Criterion = { label: string; rating: string; points: number; weight: number; source: string; reason: string; adjustments: string[] };

export const oppData = (o: Opp) => o.data as unknown as OppData;

const FEAS_FILL: Record<string, string> = { ready: "bg-success-fill", with_prerequisites: "bg-gold", needs_discovery: "bg-info-fill", not_recommended: "bg-line-strong" };

export function FeasibilityDistribution({ counts }: { counts: AssessmentView["feasibilityCounts"] }) {
  const total = counts.reduce((s, c) => s + c.count, 0);
  if (!total) return null;
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-surface-sunken" role="img" aria-label={counts.map((c) => `${FEASIBILITY_META[c.feasibility].short}: ${c.count}`).join(", ")}>
        {counts.filter((c) => c.count).map((c) => (
          <div key={c.feasibility} className={FEAS_FILL[c.feasibility]} style={{ width: `${(c.count / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-4">
        {counts.map((c) => (
          <li key={c.feasibility} className="flex items-center gap-2 text-secondary">
            <span aria-hidden className={cx("h-2.5 w-2.5 rounded-full", FEAS_FILL[c.feasibility])} />
            {FEASIBILITY_META[c.feasibility].short} <strong className="ml-auto tabular-nums text-heading">{c.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OpportunityCard({ o, reportHref, reveal }: { o: Opp; reportHref: string; reveal?: number }) {
  const d = oppData(o);
  return (
    <Card as="article" className="flex flex-col p-5" lift reveal={reveal}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-secondary">#{o.rank ?? "–"} · {CATEGORY_BY_ID.get(o.categoryId)?.name ?? o.categoryId}</p>
        <FeasibilityBadge feasibility={o.feasibility} />
      </div>
      <h3 className="h-section mt-2 text-[18px]">{o.title}</h3>
      <dl className="mt-3 space-y-3 text-[14.5px] leading-relaxed">
        <div>
          <dt className="font-semibold text-heading">What the client gains</dt>
          <dd className="text-ink">{d.expectedBenefit}</dd>
        </div>
        <div>
          <dt className="font-semibold text-heading">Where it fits</dt>
          <dd className="text-ink">{d.integrationPoint}</dd>
        </div>
        <div>
          <dt className="mb-1 font-semibold text-heading" title="Feasibility first, then value, effort and evidence (transparent rubric)">Priority</dt>
          <dd>
            <ScoreBar value={o.priorityScore} label="priority score" />
          </dd>
        </div>
      </dl>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-divider pt-4">
        <EvidenceRefs refs={o.evidenceRefs} base={reportHref} max={4} />
        <Link href={`${reportHref}#opp-${o.id}`} className="shrink-0 text-[14px] font-semibold text-gold-text underline-offset-4 hover:underline">
          Full details →
        </Link>
      </div>
    </Card>
  );
}

export function TechnologyTable({ items, reportHref, compact = false }: { items: AssessmentView["technologies"]; reportHref: string; compact?: boolean }) {
  const shown = compact ? items.filter((t) => t.certainty !== "possible").slice(0, 10) : items;
  if (!shown.length) return <p className="text-[14.5px] text-secondary">No technology could be confirmed from public signals. This is common for custom-built or heavily protected sites, and is worth asking the client about.</p>;
  if (compact) {
    // Half-width card: a list, not a 4-column table (which was cut off). Evidence is one "N sources" link.
    return (
      <ul className="divide-y divide-divider">
        {shown.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-heading">{t.label}</p>
              <p className="text-[13.5px] text-secondary">{(t.detail as { categoryLabel?: string }).categoryLabel ?? t.category}</p>
            </div>
            <div className="flex items-center gap-2">
              <CertaintyBadge certainty={t.certainty} />
              <EvidenceRefs refs={t.refs} base={reportHref} />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-[14px]">
        <thead className="text-[13px] text-secondary">
          <tr className="border-b border-line">
            <th scope="col" className="py-2 pr-3 font-semibold">Technology</th>
            <th scope="col" className="py-2 pr-3 font-semibold">Type</th>
            <th scope="col" className="py-2 pr-3 font-semibold">How sure</th>
            <th scope="col" className="py-2 font-semibold">Evidence</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider">
          {shown.map((t) => (
            <tr key={t.id} className="align-top">
              <td className="py-2.5 pr-3">
                <span className="font-semibold text-heading">{t.label}</span>
                {t.limitations && <p className="mt-0.5 text-[13px] text-secondary">{t.limitations}</p>}
              </td>
              <td className="py-2.5 pr-3 text-secondary">{(t.detail as { categoryLabel?: string }).categoryLabel ?? t.category}</td>
              <td className="py-2.5 pr-3">
                <CertaintyBadge certainty={t.certainty} />
              </td>
              <td className="py-2.5">
                <EvidenceRefs refs={t.refs} base={reportHref} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Claim = { text?: string; value?: string; explanation?: string; name?: string; description?: string; observation?: string; type?: string; steps?: string[]; evidence: string[]; weak?: boolean } | null;

export function ClaimLine({ c, reportHref, children }: { c: Claim; reportHref: string; children: React.ReactNode }) {
  if (!c) return <span className="text-muted">Not determined from the evidence.</span>;
  return (
    <span>
      {children}{" "}
      <EvidenceRefs refs={c.evidence} base={reportHref} max={3} />
      {c.weak && (
        <Badge tone="warning" title="The cited evidence shares few words with this statement — verify before relying on it.">
          weakly supported
        </Badge>
      )}
    </span>
  );
}

export function BusinessOverview({ view, reportHref, full = false }: { view: AssessmentView; reportHref: string; full?: boolean }) {
  const p = view.profile?.data as
    | { businessName: string | null; summary: Claim; industry: Claim; businessModel: Claim; offerings: Claim[]; customerSegments: Claim[]; userJourneys: Claim[]; operationalSignals: Claim[]; sufficiency: string }
    | undefined;
  if (!p) {
    const st = view.stages.find((s) => s.stage === "business");
    return <Callout tone="warning" title="Business understanding not available">{st?.message ?? "This stage has not run."}</Callout>;
  }
  return (
    <div className="space-y-5 text-[15px] leading-relaxed">
      <p className="text-ink">
        <ClaimLine c={p.summary} reportHref={reportHref}>
          {p.summary?.text}
        </ClaimLine>
      </p>
      <dl className="grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-[13px] font-semibold text-secondary">Industry</dt>
          <dd className="mt-0.5">
            <ClaimLine c={p.industry} reportHref={reportHref}>
              {p.industry?.value}
            </ClaimLine>
          </dd>
        </div>
        <div>
          <dt className="text-[13px] font-semibold text-secondary">Business model</dt>
          <dd className="mt-0.5">
            <ClaimLine c={p.businessModel} reportHref={reportHref}>
              <span className="capitalize">{p.businessModel?.value?.replace(/_/g, " ")}</span>
            </ClaimLine>
          </dd>
        </div>
        <div>
          <dt className="text-[13px] font-semibold text-secondary" title="How much public information there was to go on">How sure we are</dt>
          <dd className="mt-0.5">
            <Badge tone={p.sufficiency === "sufficient" ? "success" : p.sufficiency === "partial" ? "warning" : "error"}>
              {p.sufficiency === "sufficient" ? "High — clear public info" : p.sufficiency === "partial" ? "Medium — some gaps" : "Low — little public info"}
            </Badge>
          </dd>
        </div>
      </dl>
      {full && (
        <div className="grid gap-6 pt-2 md:grid-cols-2">
          <ClaimList title="Products & services" items={p.offerings} render={(c) => <><strong className="text-heading">{c!.name}</strong> — {c!.description}</>} reportHref={reportHref} />
          <ClaimList title="Customer segments" items={p.customerSegments} render={(c) => c!.text} reportHref={reportHref} />
          <ClaimList title="Customer journeys" items={p.userJourneys} render={(c) => <><strong className="text-heading">{c!.name}:</strong> {c!.steps?.join(" → ")}</>} reportHref={reportHref} />
          <ClaimList title="Observed operational processes" items={p.operationalSignals} render={(c) => <><span className="text-[13px] font-semibold capitalize text-secondary">{c!.type?.replace(/_/g, " ")}:</span> {c!.observation}</>} reportHref={reportHref} />
        </div>
      )}
    </div>
  );
}

function ClaimList({ title, items, render, reportHref }: { title: string; items: Claim[]; render: (c: Claim) => React.ReactNode; reportHref: string }) {
  return (
    <div>
      <h3 className="mb-2 text-[14px] font-bold text-heading">{title}</h3>
      {items?.length ? (
        <ul className="space-y-2 text-[14px] text-secondary">
          {items.map((c, i) => (
            <li key={i}>
              <ClaimLine c={c} reportHref={reportHref}>
                {render(c)}
              </ClaimLine>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-muted">Nothing could be established from the evidence.</p>
      )}
    </div>
  );
}

export function StageNotices({ view }: { view: AssessmentView }) {
  const notes = view.stages.filter((s) => s.status === "skipped" || s.status === "failed");
  if (!notes.length) return null;
  const order = ["discover", "detect", "business", "opportunities", "score", "report"];
  return (
    <div className="space-y-2">
      {notes
        .sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage))
        .map((s) => (
          <Callout key={s.stage} tone={s.status === "failed" ? "error" : "warning"} title={`${s.stage[0].toUpperCase()}${s.stage.slice(1)} stage ${s.status}`}>
            {s.message}
          </Callout>
        ))}
    </div>
  );
}

export function CriteriaTable({ o }: { o: Opp }) {
  const criteria = Object.values((o.scores ?? {}) as Record<string, Criterion>);
  if (!criteria.length) return <p className="text-[13.5px] text-muted">Not scored.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-[13px]">
        <caption className="sr-only">Scoring breakdown for {o.title}</caption>
        <thead className="text-[12px] text-secondary">
          <tr className="border-b border-line">
            <th scope="col" className="py-2 pr-3 font-semibold">Criterion</th>
            <th scope="col" className="py-2 pr-3 font-semibold">Rating</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Points</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Weight</th>
            <th scope="col" className="py-2 font-semibold">Why</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider align-top">
          {criteria.map((c) => (
            <tr key={c.label}>
              <td className="py-2 pr-3 font-semibold text-heading">{c.label}</td>
              <td className="py-2 pr-3 capitalize">{c.rating}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{c.points}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{Math.round(c.weight * 100)}%</td>
              <td className="py-2 text-secondary">
                {c.reason}
                {c.adjustments.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-[12.5px] text-muted">
                    {c.adjustments.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                )}
                <span className="mt-0.5 block text-[12px] text-muted">Rated by: {c.source === "model" ? "AI" : c.source}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OpportunityDetail({ o }: { o: Opp }) {
  const d = oppData(o);
  const list = (items: string[]) => (items?.length ? <ul className="list-disc space-y-1 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-muted">None identified.</p>);
  return (
    <Card as="article" id={`opp-${o.id}`} className="avoid-break scroll-mt-24 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-secondary">
            Priority #{o.rank ?? "–"} · {CATEGORY_BY_ID.get(o.categoryId)?.name ?? o.categoryId}
          </p>
          <h3 className="h-section mt-1 text-[20px]">{o.title}</h3>
        </div>
        <div className="flex flex-col items-end gap-2">
          <FeasibilityBadge feasibility={o.feasibility} />
          <div className="w-44">
            <ScoreBar value={o.priorityScore} label="priority score" />
          </div>
        </div>
      </div>
      {o.feasibilityReasons.length > 0 && (
        <p className="mt-3 text-[13.5px] text-secondary">
          <strong className="text-heading">Why this classification:</strong> {o.feasibilityReasons.join(" ")}
        </p>
      )}
      <div className="mt-5 grid gap-x-8 gap-y-4 text-[14px] text-secondary md:grid-cols-2">
        <Field title="Business problem">{d.businessProblem}</Field>
        <Field title="How it works today">{d.currentProcess}</Field>
        <Field title="Proposed AI capability">{d.proposedCapability}</Field>
        <Field title="How it would work">{d.howItWorks}</Field>
        <Field title="Where it integrates">{d.integrationPoint}</Field>
        <Field title="Expected business benefit">{d.expectedBenefit}</Field>
        <Field title="Required data">{list(d.requiredData)}</Field>
        <Field title="Required APIs & integrations">{list(d.requiredIntegrations)}</Field>
        <Field title="Technical dependencies">{list(d.dependencies)}</Field>
        <Field title="Security & privacy">{d.securityPrivacy}</Field>
        <Field title="Limitations">{d.limitations}</Field>
        <Field title="Open questions">{list(d.openQuestions)}</Field>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-divider pt-4 text-[13px]">
        <span className="font-semibold text-heading">Supporting evidence:</span>
        <EvidenceRefs refs={o.evidenceRefs} max={10} variant="list" />
        {(o.grounding as { weak?: boolean }).weak && <Badge tone="warning">weakly supported</Badge>}
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer text-[13.5px] font-semibold text-gold-text">Scoring breakdown (transparent rubric)</summary>
        <div className="mt-3">
          <CriteriaTable o={o} />
        </div>
      </details>
    </Card>
  );
}

function Field({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-1 text-[13px] font-bold text-heading">{title}</h4>
      <div>{children}</div>
    </div>
  );
}

export function EvidenceAppendix({ evidence }: { evidence: AssessmentView["evidence"] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-[12.5px]">
        <caption className="sr-only">All evidence collected for this assessment</caption>
        <thead className="text-[12px] text-secondary">
          <tr className="border-b border-line">
            <th scope="col" className="py-2 pr-3 font-semibold">Ref</th>
            <th scope="col" className="py-2 pr-3 font-semibold">Type</th>
            <th scope="col" className="py-2 pr-3 font-semibold">Location</th>
            <th scope="col" className="py-2 font-semibold">Excerpt</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider align-top">
          {evidence.map((e) => (
            <tr key={e.id} id={e.ref} className="scroll-mt-24 target:bg-gold-wash">
              <td className="py-2 pr-3 font-mono font-semibold text-gold-text">{e.ref}</td>
              <td className="py-2 pr-3 whitespace-nowrap text-secondary">
                {e.kind.replace(/_/g, " ")}
                {e.confidential && (
                  <span className="ml-1">
                    <Badge tone="error">confidential</Badge>
                  </span>
                )}
              </td>
              <td className="max-w-[260px] break-words py-2 pr-3 font-mono text-[11.5px] text-muted">{e.location}</td>
              {/* Rendered as text (React escapes it): untrusted site content can never inject markup. */}
              <td className="py-2 break-words text-ink">{e.confidential ? "Confidential client document excerpt (hidden in report view)." : e.excerpt}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
