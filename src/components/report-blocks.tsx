import Link from "next/link";
import { CATEGORY_BY_ID } from "@/lib/intel/catalogue";
import type { AssessmentView } from "@/lib/report/queries";
import { pageName } from "@/lib/report/public";
import { modelLabel } from "@/lib/intel/local/business";
import { EvidenceExplorer, type EvidenceRow } from "./evidence-explorer";
import { BagIcon, BuildingIcon, CogIcon, GaugeIcon, RouteIcon, UsersIcon } from "./icons";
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
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-caption sm:grid-cols-4">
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
        <p className="text-caption font-medium text-secondary">#{o.rank ?? "–"} · {CATEGORY_BY_ID.get(o.categoryId)?.name ?? o.categoryId}</p>
        <FeasibilityBadge feasibility={o.feasibility} />
      </div>
      <h3 className="h-section mt-2 text-sub">{o.title}</h3>
      <dl className="mb-5 mt-3 space-y-3 text-body leading-relaxed">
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
        <Link href={`${reportHref}#opp-${o.id}`} className="shrink-0 text-small font-semibold text-gold-text underline-offset-4 hover:underline">
          Full details →
        </Link>
      </div>
    </Card>
  );
}

export function TechnologyTable({ items, reportHref, compact = false }: { items: AssessmentView["technologies"]; reportHref: string; compact?: boolean }) {
  const shown = compact ? items.filter((t) => t.certainty !== "possible").slice(0, 10) : items;
  if (!shown.length) return <p className="text-body text-secondary">No technology could be confirmed from public signals. This is common for custom-built or heavily protected sites, and is worth asking the client about.</p>;
  if (compact) {
    // Half-width card: a list, not a 4-column table (which was cut off). Evidence is one "N sources" link.
    return (
      <ul className="divide-y divide-divider">
        {shown.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="text-body font-semibold text-heading">{t.label}</p>
              <p className="text-small text-secondary">{(t.detail as { categoryLabel?: string }).categoryLabel ?? t.category}</p>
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
      <table className="w-full min-w-[560px] text-left text-small">
        <thead className="text-caption text-secondary">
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
                {t.limitations && <p className="mt-0.5 text-caption text-secondary">{t.limitations}</p>}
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

export function BusinessOverview({ view, reportHref, full = false }: { view: AssessmentView; reportHref: string; full?: boolean }) {
  const p = view.profile?.data as
    | { businessName: string | null; summary: Claim; industry: Claim; businessModel: Claim; offerings: Claim[]; customerSegments: Claim[]; userJourneys: Claim[]; operationalSignals: Claim[]; sufficiency: string }
    | undefined;
  if (!p) {
    const st = view.stages.find((s) => s.stage === "business");
    return <Callout tone="warning" title="Business understanding not available">{st?.message ?? "This stage has not run."}</Callout>;
  }
  const sure = SURE[p.sufficiency] ?? SURE.insufficient;
  return (
    <div className="space-y-6 text-body leading-relaxed text-ink">
      <div className="rounded-r-[14px] border-l-4 border-gold bg-surface-warm px-5 py-4">
        <p className={full ? "text-lead leading-relaxed" : ""}>{p.summary?.text ?? "Not clear from the public pages."}</p>
        {p.summary && (
          <p className="mt-2">
            <Sources c={p.summary} reportHref={reportHref} />
          </p>
        )}
      </div>
      <dl className={cx("grid gap-3", full && "sm:grid-cols-3")}>
        <Fact icon={<BuildingIcon />} label="Industry" foot={<Sources c={p.industry} reportHref={reportHref} />}>
          {p.industry?.value ?? "Not clear yet"}
        </Fact>
        <Fact icon={<BagIcon />} label="Type of business" foot={<Sources c={p.businessModel} reportHref={reportHref} />}>
          <span className="inline-block first-letter:uppercase">{p.businessModel?.value ? modelLabel(p.businessModel.value) : "Not clear yet"}</span>
        </Fact>
        <Fact
          icon={<GaugeIcon />}
          label="How sure we are"
          foot={
            <span aria-hidden className="flex w-full gap-1.5">
              {[1, 2, 3].map((n) => (
                <i key={n} className={cx("h-2 flex-1 rounded-full", n <= sure.level ? "bg-gold" : "bg-surface-sunken")} />
              ))}
            </span>
          }
        >
          {sure.label}
        </Fact>
      </dl>
      {full && (
        <div className="grid gap-4 md:grid-cols-2">
          <ClaimList icon={<BagIcon />} title="What they offer" items={p.offerings} render={(c) => <><strong className="text-heading">{c!.name}</strong><span className="block text-secondary">{plainOffering(c!.description)}</span></>} reportHref={reportHref} />
          <ClaimList icon={<UsersIcon />} title="Who they serve" items={p.customerSegments} render={(c) => c!.text} reportHref={reportHref} />
          <ClaimList icon={<RouteIcon />} title="How customers use the site" items={p.userJourneys} render={(c) => <><strong className="text-heading">{c!.name}</strong><span className="block text-secondary">{c!.steps?.join(" → ")}</span></>} reportHref={reportHref} />
          <ClaimList icon={<CogIcon />} title="What already runs in the background" items={p.operationalSignals} render={(c) => <><strong className="inline-block text-heading first-letter:uppercase">{c!.type?.replace(/_/g, " ")}</strong><span className="block text-secondary">{c!.observation}</span></>} reportHref={reportHref} />
        </div>
      )}
    </div>
  );
}

const SURE: Record<string, { label: string; level: number }> = {
  sufficient: { label: "High: clear public information", level: 3 },
  partial: { label: "Medium: some gaps", level: 2 },
  insufficient: { label: "Low: little public information", level: 1 },
};

/** The analyst writes "Featured on /tours." when it has no better description; say it with the page's name. */
const plainOffering = (d?: string) => d?.replace(/^Featured on (\S+?)\.?$/, (_, path: string) => `Seen on the ${sitePage(`https://x${path}`)}`);
/** "Your home page" -> "home page" (the team reads this, not the site owner) */
const sitePage = (url: string) => pageName(url).replace(/^Your /, "").replace("your site", "the site");

function Sources({ c, reportHref }: { c: Claim; reportHref: string }) {
  if (!c) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <EvidenceRefs refs={c.evidence} base={reportHref} max={3} />
      {c.weak && (
        <Badge tone="warning" title="The source shares few words with this statement. Check it before relying on it.">
          Please double-check
        </Badge>
      )}
    </span>
  );
}

function Fact({ icon, label, children, foot }: { icon: React.ReactNode; label: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="card-lift flex flex-col rounded-[var(--radius-card)] border border-line-gold bg-surface p-4">
      <dt className="flex items-center gap-2.5 text-small font-medium text-secondary">
        <span aria-hidden className="ec-tile ec-icon shrink-0">{icon}</span>
        {label}
      </dt>
      <dd className="mt-2.5 flex flex-1 flex-col justify-between gap-3">
        <span className="text-lead font-bold leading-snug text-heading">{children}</span>
        {foot}
      </dd>
    </div>
  );
}

function ClaimList({ icon, title, items, render, reportHref }: { icon: React.ReactNode; title: string; items: Claim[]; render: (c: Claim) => React.ReactNode; reportHref: string }) {
  return (
    <div className="avoid-break rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <h3 className="flex items-center gap-3 text-lead font-bold text-heading">
        <span aria-hidden className="ec-tile shrink-0">{icon}</span>
        {title}
      </h3>
      {items?.length ? (
        <ul className="mt-3 divide-y divide-divider text-body">
          {items.map((c, i) => (
            <li key={i} className="flex flex-col items-start gap-2 py-3 last:pb-0">
              <div>{render(c)}</div>
              <Sources c={c} reportHref={reportHref} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-body text-secondary">Not visible on the public pages. A good question for the client.</p>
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
  if (!criteria.length) return <p className="text-small text-muted">Not scored.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-caption">
        <caption className="sr-only">Scoring breakdown for {o.title}</caption>
        <thead className="text-micro text-secondary">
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
                  <ul className="mt-1 list-disc pl-4 text-caption text-muted">
                    {c.adjustments.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                )}
                <span className="mt-0.5 block text-micro text-muted">Rated by: {c.source === "model" ? "AI" : c.source}</span>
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
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
        <div>
          <p className="text-caption font-medium text-secondary">
            Priority #{o.rank ?? "–"} · {CATEGORY_BY_ID.get(o.categoryId)?.name ?? o.categoryId}
          </p>
          <h3 className="h-section mt-1 text-card">{o.title}</h3>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3 lg:flex-col lg:items-end lg:gap-2">
          <FeasibilityBadge feasibility={o.feasibility} />
          <div className="w-44">
            <ScoreBar value={o.priorityScore} label="priority score" />
          </div>
        </div>
      </div>
      {o.feasibilityReasons.length > 0 && (
        <p className="mt-3 text-small text-secondary">
          <strong className="text-heading">Why this label:</strong> {o.feasibilityReasons.join(" ")}
        </p>
      )}
      <div className="mt-5 grid gap-x-8 gap-y-4 text-small text-secondary md:grid-cols-2">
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
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-divider pt-4 text-caption">
        <span className="font-semibold text-heading">Supporting evidence:</span>
        <EvidenceRefs refs={o.evidenceRefs} max={10} variant="list" />
        {(o.grounding as { weak?: boolean }).weak && <Badge tone="warning">Please double-check</Badge>}
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer text-small font-semibold text-gold-text">How this idea was scored</summary>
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
      <h4 className="mb-1 text-caption font-bold text-heading">{title}</h4>
      <div>{children}</div>
    </div>
  );
}

/** What each kind of evidence is, in everyday words: [filter group, name]. */
const EVIDENCE_PLAIN: Record<string, [string, string]> = {
  http_header: ["Technology signs", "Message from the web server"],
  cookie: ["Technology signs", "Cookie set by the site"],
  script_src: ["Technology signs", "Tool loaded by the page"],
  meta_tag: ["Technology signs", "Hidden page label"],
  html_marker: ["Technology signs", "Sign in the page code"],
  link: ["Technology signs", "Link on the page"],
  text_excerpt: ["Page text", "Text on the page"],
  form: ["Forms", "Form on the page"],
  structured_data: ["Site information", "Business details written for search engines"],
  robots: ["Site information", "The site's rules for visiting tools"],
  sitemap: ["Site information", "The site's list of pages"],
  document_excerpt: ["Documents", "Client document"],
  user_context: ["Notes given to us", "Note entered with the scan"],
};

export function EvidenceAppendix({ evidence }: { evidence: AssessmentView["evidence"] }) {
  const rows: EvidenceRow[] = evidence.map((e) => {
    const [group, type] = EVIDENCE_PLAIN[e.kind] ?? ["Other", e.kind.replace(/_/g, " ")];
    const url = e.confidential ? null : (e.location.match(/^https?:\/\/[^\s]+/)?.[0] ?? null);
    const page = e.kind === "robots" ? "robots.txt" : e.kind === "sitemap" ? "Sitemap" : url ? sitePage(url) : e.confidential ? "Private" : e.location;
    // robots/sitemap excerpts are our own short notes; the wording is only made easier to read
    const text = e.confidential
      ? "Private client document. The text is hidden here."
      : e.kind === "robots" || e.kind === "sitemap"
        ? e.excerpt.replace(/robots\.txt present; (\d+) page\(s\) skipped because robots\.txt disallows them\.?/, "The site asks tools not to read some pages, so we skipped $1.").replace(/Sitemap lists (\d+) URL\(s\)\.?/, "The site lists $1 pages.")
        : e.excerpt;
    return { ref: e.ref, group, type, where: page.charAt(0).toUpperCase() + page.slice(1), url, text, confidential: e.confidential };
  });
  return <EvidenceExplorer rows={rows} />;
}
