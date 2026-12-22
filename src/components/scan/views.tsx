import { RULES_BY_ID } from "@/lib/detect/rules";
import { CATEGORY_BY_ID } from "@/lib/intel/catalogue";
import { modelLabel } from "@/lib/intel/local/business";
import { ideaTicket, plainReasons, RATING_KEYS, ratingLabel, ratingWord, sitePage, type SourceGroup } from "@/lib/report/brief";
import { partPercent, scoreColor, scoreSentence, SCORE_PLAIN, strongestFirst } from "@/lib/report/plain";
import type { AssessmentView } from "@/lib/report/queries";
import type { Readiness } from "@/lib/scoring/readiness";
import { ArrowRightIcon, ChevronIcon } from "../icons";
import { Badge, Callout, CertaintyBadge, FEASIBILITY_META } from "../ui";
import { Rating, ScoreChip, StatusDot } from "./bits";
import { ProofTable, SourceButton } from "./sources";
import { CopyButton, GoTo, IdeaPicker } from "./workspace";

/** The five parts of a scan, as the team reads them. Every value comes from the saved assessment. */

type Opp = AssessmentView["opportunities"][number];
type Criterion = { label: string; rating: string; points: number; weight: number; source: string; reason: string; adjustments: string[] };
type IdeaData = {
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
  connection?: string;
};
type Claim = { text?: string; value?: string; explanation?: string; name?: string; description?: string; observation?: string; type?: string; steps?: string[]; evidence: string[]; weak?: boolean };
type Profile = { summary: Claim | null; industry: Claim | null; businessModel: Claim | null; offerings: Claim[]; customerSegments: Claim[]; userJourneys: Claim[]; operationalSignals: Claim[] };

const data = (o: Opp) => o.data as unknown as IdeaData;
const profileOf = (view: AssessmentView) => view.profile?.data as unknown as Profile | undefined;
const criteriaOf = (o: Opp) => (o.scores ?? {}) as Record<string, Criterion>;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const techName = (label: string) => (label === "AI assistant wording (unverified)" ? "The site talks about AI" : label);

/** Known platforms we can connect to, sure enough to plan on. */
const connectable = (view: AssessmentView) => view.technologies.filter((t) => t.certainty !== "possible" && RULES_BY_ID.get(t.key)?.integration);

export function questionCount(view: AssessmentView) {
  return view.questions.length + view.opportunities.reduce((n, o) => n + data(o).openQuestions.length, 0);
}

/** Which statements rely on which source, for "Backs up" in the proof table. */
export function sourceUses(view: AssessmentView): Map<string, string[]> {
  const uses = new Map<string, string[]>();
  const add = (refs: string[] | undefined, what: string) => refs?.forEach((r) => uses.set(r, [...(uses.get(r) ?? []), what]));
  view.opportunities.forEach((o) => add(o.evidenceRefs, `Idea: ${o.title}`));
  view.technologies.forEach((t) => add(t.refs, techName(t.label)));
  view.capabilities.forEach((c) => add(c.refs, c.label));
  const p = profileOf(view);
  if (p) {
    [p.summary, p.industry, p.businessModel].forEach((c) => add(c?.evidence, "About the business"));
    p.offerings?.forEach((c) => add(c.evidence, `They sell: ${c.name}`));
    p.customerSegments?.forEach((c) => add(c.evidence, "Who they serve"));
    p.userJourneys?.forEach((c) => add(c.evidence, `How people buy: ${c.name}`));
    p.operationalSignals?.forEach((c) => add(c.evidence, "What the team does by hand"));
  }
  return uses;
}

function Panel({ title, note, action, children, flush }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode; flush?: boolean }) {
  return (
    <section className="t-card avoid-break min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pt-4">
        <h3 className="text-lead font-bold text-heading">{title}</h3>
        {action}
        {note && <p className="w-full text-small text-secondary">{note}</p>}
      </header>
      <div className={flush ? "mt-3" : "px-5 pb-5 pt-3"}>{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-body text-secondary">{children}</p>;

function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((x) => (
        <li key={x} className="flex gap-2.5 text-body leading-snug text-ink">
          <span aria-hidden className="mt-[3px] h-4 w-4 shrink-0 rounded-[5px] border-2 border-line-strong" />
          {x}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ Brief */

const OPENING: Record<string, string> = {
  ready: "Start here. Nothing is in the way.",
  with_prerequisites: "Start here, once a few things are sorted.",
  needs_discovery: "The best option, but talk to the client before promising it.",
  not_recommended: "Nothing here is worth building yet.",
};

export function Brief({ view }: { view: AssessmentView }) {
  const [top] = view.opportunities;
  const p = profileOf(view);
  const known = connectable(view);
  const sure = view.technologies.filter((t) => t.certainty !== "possible");
  const problems = view.stages.filter((s) => s.status === "failed" || s.status === "skipped");
  const blockers = top ? [...(known.length ? [] : ["Find out what the website is built with. It decides how every idea connects."]), ...data(top).dependencies] : [];
  return (
    <div className="space-y-4">
      {problems.length > 0 && (
        <Callout tone="warning" title="Part of this scan did not finish, so some details below may be missing">
          {problems.map((s) => s.message).filter(Boolean).join(" ")}
        </Callout>
      )}
      {top ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="t-card t-card--lead flex flex-col p-5 md:p-6">
            <p className="text-small font-semibold text-secondary">{OPENING[top.feasibility ?? ""] ?? "The strongest idea for this client."}</p>
            <h3 className="mt-1.5 max-w-[34ch] text-section font-extrabold leading-tight tracking-[-0.02em] text-heading">{top.title}</h3>
            <dl className="mt-5 grid gap-x-7 gap-y-4 md:grid-cols-3">
              <Fact label="Where it goes in">{data(top).integrationPoint}</Fact>
              <Fact label="What it does">{data(top).proposedCapability}</Fact>
              <Fact label="What the client gains">{data(top).expectedBenefit}</Fact>
            </dl>
            <div className="no-print mt-auto flex flex-wrap gap-2 pt-5">
              <GoTo view="ideas" idea={top.id} className="t-btn t-btn--gold">
                Open the build sheet <ArrowRightIcon size={16} />
              </GoTo>
              <CopyButton text={ticketFor(view, top)}>Copy as a ticket</CopyButton>
            </div>
          </section>
          <Panel title="Sort out first">
            {blockers.length ? <Checklist items={blockers} /> : <Empty>Nothing. This can start now.</Empty>}
            {questionCount(view) > 0 && (
              <GoTo view="ask" className="t-link mt-4 inline-block">
                {questionCount(view)} questions to ask the client
              </GoTo>
            )}
          </Panel>
        </div>
      ) : (
        <Callout tone="info" title="No AI idea is worth suggesting yet">
          {view.overallRationale || "Nothing on the website gave enough proof for one. The client's answers may change that."}
        </Callout>
      )}

      {view.opportunities.length > 0 && <Compare view={view} />}

      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        <Panel title="The business">
          {p ? (
            <>
              <p className="text-body leading-relaxed text-ink">{p.businessModel?.explanation ?? p.summary?.text ?? "Not clear from the public pages."}</p>
              <p className="mt-3"><SourceButton refs={(p.businessModel ?? p.summary)?.evidence ?? []} weak={(p.businessModel ?? p.summary)?.weak} /></p>
            </>
          ) : (
            <Empty>We could not work this out from the public pages.</Empty>
          )}
        </Panel>
        <Panel title="Built with" action={<GoTo view="site" className="t-link">All details</GoTo>}>
          {sure.length ? (
            <ul className="space-y-2">
              {sure.slice(0, 6).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 text-body text-ink">
                  <span className="min-w-0 truncate"><strong className="font-semibold text-heading">{t.label}</strong> <span className="text-small text-secondary">{(t.detail as { categoryLabel?: string }).categoryLabel}</span></span>
                  <CertaintyBadge certainty={t.certainty} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing we could confirm from outside. Ask the client.</Empty>
          )}
          {!known.length && sure.length > 0 && <p className="mt-3 text-small text-secondary">None of these tells us how to connect to the website.</p>}
        </Panel>
        <Panel title="Already on the website">
          {view.capabilities.length ? (
            <ul className="space-y-2">
              {view.capabilities.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 text-body text-ink">
                  {c.label}
                  <SourceButton refs={c.refs} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No forms, search, accounts or checkout on the pages we read.</Empty>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="t-label">{label}</dt>
      <dd className="mt-1 text-body leading-relaxed text-ink">{children}</dd>
    </div>
  );
}

const COMPARE = ["businessValue", "implementationEffort", "integrationComplexity", "dataReadiness", "operationalRisk"];

/** Every idea on one line each: replaces separate ranking, effort, risk and cost sections. */
function Compare({ view }: { view: AssessmentView }) {
  return (
    <Panel title="All ideas side by side" note="Best first: what can start soonest, then the higher score." flush>
      <div className="overflow-x-auto">
        <table className="t-table t-table--stack min-[768px]:min-w-[820px]">
          <thead>
            <tr>
              <th scope="col">Idea</th>
              <th scope="col">Status</th>
              {COMPARE.map((k) => <th key={k} scope="col">{ratingLabel(k)}</th>)}
              <th scope="col" className="text-right">Score</th>
            </tr>
          </thead>
          <tbody>
            {view.opportunities.map((o) => (
              <tr key={o.id}>
                <th scope="row" className="min-[768px]:min-w-[240px]">
                  <GoTo view="ideas" idea={o.id} className="font-semibold text-heading underline-offset-4 hover:underline">{o.title}</GoTo>
                </th>
                <td data-label="Status"><StatusDot feasibility={o.feasibility} /></td>
                {COMPARE.map((k) => <td key={k} data-label={ratingLabel(k)}><Rating {...ratingWord(k, criteriaOf(o)[k]?.rating)} /></td>)}
                <td data-label="Score" className="min-[768px]:text-right"><ScoreChip score={o.priorityScore} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ Ideas */

function ticketFor(view: AssessmentView, o: Opp) {
  return ideaTicket(view.assessment.targetUrl, { ...data(o), title: o.title, status: FEASIBILITY_META[o.feasibility ?? ""]?.label ?? "Not scored", why: plainReasons(o.feasibilityReasons) });
}

export function Ideas({ view }: { view: AssessmentView }) {
  const ruledOut = view.notRecommended.length > 0 && (
    <details className="fold t-card">
      <summary className="flex items-center justify-between gap-2 px-4 py-3 text-small font-semibold text-heading">
        Ruled out ({view.notRecommended.length})
        <ChevronIcon size={16} className="chev text-secondary" />
      </summary>
      <ul className="max-h-[320px] space-y-3 overflow-y-auto border-t border-divider px-4 py-3 text-caption leading-relaxed text-secondary" data-lenis-prevent>
        {view.notRecommended.map((r) => (
          <li key={r.categoryId}>
            <strong className="block text-heading">{CATEGORY_BY_ID.get(r.categoryId)?.name ?? r.categoryId}</strong>
            {r.reason}
          </li>
        ))}
      </ul>
    </details>
  );
  if (!view.opportunities.length) {
    return (
      <div className="space-y-4">
        <Callout tone="info" title="No idea had enough proof behind it">{view.overallRationale ?? "Ask the client the open questions, then scan again."}</Callout>
        {ruledOut}
      </div>
    );
  }
  return (
    <IdeaPicker ideas={view.opportunities.map((o) => ({ id: o.id, title: o.title, feasibility: o.feasibility, score: o.priorityScore, sheet: <BuildSheet view={view} o={o} /> }))}>
      {ruledOut}
    </IdeaPicker>
  );
}

const CONNECTS: Record<string, string> = { webhook: "The website sends new data out by itself (webhook)", api: "Our service reads and writes through an API", embed: "One script tag on the page" };

function BuildSheet({ view, o }: { view: AssessmentView; o: Opp }) {
  const d = data(o);
  const c = criteriaOf(o);
  const why = plainReasons(o.feasibilityReasons);
  return (
    <article className="t-card overflow-hidden" aria-label={o.title}>
      <header className="flex flex-wrap items-start justify-between gap-4 p-5 md:px-6">
        <div className="min-w-0 max-w-[60ch]">
          <StatusDot feasibility={o.feasibility} />
          <h3 className="mt-1 text-card font-extrabold leading-tight tracking-[-0.015em] text-heading">{o.title}</h3>
          <p className="mt-1.5 text-small text-secondary">{why.join(" ")}</p>
        </div>
        <div className="flex items-center gap-3">
          <SourceButton refs={o.evidenceRefs} weak={(o.grounding as { weak?: boolean } | null)?.weak} />
          <CopyButton text={ticketFor(view, o)}>Copy as a ticket</CopyButton>
        </div>
      </header>

      {/* How the pieces fit: what goes in, what AI does with it, where people see the result */}
      <ol className="t-flow" aria-label="How it fits together">
        <li>
          <p className="t-label">1. It reads</p>
          <ul className="mt-1.5 space-y-1">{d.requiredData.length ? d.requiredData.map((x) => <li key={x}>{x}</li>) : <li>Nothing extra</li>}</ul>
        </li>
        <li className="is-ai">
          <p className="t-label">2. AI does the work</p>
          <p className="mt-1.5">{d.howItWorks}</p>
        </li>
        <li>
          <p className="t-label">3. It goes in here</p>
          <p className="mt-1.5">{d.integrationPoint}</p>
          {d.connection && CONNECTS[d.connection] && <p className="mt-2 text-small text-secondary">{CONNECTS[d.connection]}.</p>}
        </li>
      </ol>

      <div className="grid gap-x-8 gap-y-6 p-5 md:grid-cols-2 md:px-6">
        <Block title="Today">{d.businessProblem} {d.currentProcess}</Block>
        <Block title="Once it's live">{d.proposedCapability}</Block>
        <Block title="Before you start">{d.dependencies.length + d.requiredIntegrations.length ? <Checklist items={[...d.dependencies, ...d.requiredIntegrations.map((x) => `Connection: ${x}`)]} /> : "Nothing to prepare."}</Block>
        <Block title="Ask the client">{d.openQuestions.length ? <Checklist items={d.openQuestions} /> : "No open questions."}</Block>
        <Block title="Take care">{d.securityPrivacy} {d.limitations}</Block>
        <Block title="How to sell it">{d.expectedBenefit}</Block>
      </div>

      <dl className="t-ratings">
        {RATING_KEYS.map((k) => (
          <div key={k} title={c[k]?.reason}>
            <dt>{ratingLabel(k)}</dt>
            <dd><Rating {...ratingWord(k, c[k]?.rating)} /></dd>
          </div>
        ))}
      </dl>
      {Object.keys(c).length > 0 && (
        <details className="fold border-t border-divider">
          <summary className="flex items-center gap-2 px-5 py-3 text-small font-semibold text-heading md:px-6">
            <ChevronIcon size={16} className="chev text-secondary" />
            Why it scored {o.priorityScore ?? "–"} out of 100
          </summary>
          <div className="overflow-x-auto pb-3">
            <table className="t-table min-w-[640px]">
              <thead>
                <tr><th scope="col">What we looked at</th><th scope="col" className="text-right">Points</th><th scope="col" className="text-right">Counts for</th><th scope="col">Why</th></tr>
              </thead>
              <tbody>
                {Object.values(c).map((x) => (
                  <tr key={x.label}>
                    <th scope="row">{x.label}</th>
                    <td className="text-right tabular-nums">{x.points}</td>
                    <td className="text-right tabular-nums">{Math.round(x.weight * 100)}%</td>
                    <td>{[x.reason, ...x.adjustments].join(" ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </article>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="avoid-break">
      <h4 className="t-label mb-1.5">{title}</h4>
      <div className="text-body leading-relaxed text-ink">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ Website */

export function Website({ view }: { view: AssessmentView }) {
  const p = profileOf(view);
  const readiness = view.assessment.readiness as unknown as Readiness | null;
  const pages = new Map<string, AssessmentView["pages"]>();
  view.pages.forEach((x) => pages.set(x.pageType, [...(pages.get(x.pageType) ?? []), x]));
  return (
    <div className="space-y-4">
      <Panel title="What it's built with, and how to connect to it" note="Only what can be seen from outside. Internal systems are for the client to tell us." flush>
        {view.technologies.length ? (
          <div className="overflow-x-auto">
            <table className="t-table t-table--stack min-[768px]:min-w-[720px]">
              <thead><tr><th scope="col">Found</th><th scope="col">How sure</th><th scope="col">How to connect</th><th scope="col">Proof</th></tr></thead>
              <tbody>
                {view.technologies.map((t) => {
                  const f = t.detail as { categoryLabel?: string; externalHosts?: string[] | null };
                  return (
                    <tr key={t.id}>
                      <th scope="row"><span className="font-semibold text-heading">{techName(t.label)}</span><span className="block text-caption font-normal text-secondary">{f.categoryLabel ?? t.category}</span></th>
                      <td data-label="How sure"><CertaintyBadge certainty={t.certainty} /></td>
                      <td className="is-wide" data-label="How to connect">
                        {RULES_BY_ID.get(t.key)?.integration ?? <span className="text-secondary">No direct way in</span>}
                        {f.externalHosts?.length ? <span className="mt-0.5 block text-caption text-secondary">Seen only on {f.externalHosts.join(", ")}, so it may be a separate system.</span> : null}
                      </td>
                      <td data-label="Proof"><SourceButton refs={t.refs} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 pb-5"><Empty>We recognised no tools. That is common for custom-built sites, so ask the client.</Empty></div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {readiness && (
          <Panel title={`Why the website scores ${readiness.score}`} note="Strongest part first.">
            <ul className="space-y-3">
              {strongestFirst(readiness.components).map((x) => (
                <li key={x.key}>
                  <div className="flex items-baseline justify-between gap-3 text-body">
                    <span className="font-semibold text-heading">{SCORE_PLAIN[x.key]?.label ?? x.label}</span>
                    <span className="shrink-0 whitespace-nowrap text-small tabular-nums text-secondary">{x.points} of {x.max}</span>
                  </div>
                  <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-sunken"><div className="h-full rounded-full" style={{ width: `${partPercent(x)}%`, background: scoreColor(partPercent(x)).stroke }} /></div>
                  <p className="mt-1 text-small text-secondary">{scoreSentence(x)}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel title="Handle with care" note="Rules for anything we add to this website.">
          <ul className="list-disc space-y-2 pl-5 text-body leading-relaxed text-ink">{careNotes(view).map((x) => <li key={x}>{x}</li>)}</ul>
          {p?.operationalSignals?.length ? (
            <>
              <h4 className="mt-5 text-lead font-bold text-heading">Done by hand today</h4>
              <ul className="mt-2 space-y-2.5">
                {p.operationalSignals.map((x) => (
                  <li key={x.observation} className="flex items-start justify-between gap-4 text-body leading-relaxed text-ink">
                    {x.observation}
                    <SourceButton refs={x.evidence} weak={x.weak} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Panel>
      </div>

      {p && (
        <Panel title="About the business" action={<span className="text-small text-secondary">{[p.industry?.value, p.businessModel?.value && cap(modelLabel(p.businessModel.value))].filter(Boolean).join(" · ")}</span>}>
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div>
              <h4 className="t-label mb-2">What they sell</h4>
              {p.offerings?.length ? (
                <ul className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
                  {p.offerings.map((x) => (
                    <li key={x.name}>
                      <div className="flex items-center justify-between gap-3">
                        <strong className="min-w-0 truncate text-body text-heading">{x.name}</strong>
                        <SourceButton refs={x.evidence} weak={x.weak} />
                      </div>
                      <p className="line-clamp-2 text-small leading-relaxed text-secondary print:line-clamp-none" title={x.description}>{x.description?.replace(/^Featured on (\S+?)\.?$/, (_, path: string) => `Seen on: ${sitePage(`https://x${path}`)}`)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Not clear from the public pages.</Empty>
              )}
            </div>
            <div className="space-y-6">
              <div>
                <h4 className="t-label mb-2">Who they serve</h4>
                {p.customerSegments?.length ? (
                  <ul className="space-y-2.5">
                    {p.customerSegments.map((x) => (
                      <li key={x.text} className="flex items-start justify-between gap-4 text-small leading-relaxed text-ink">{x.text}<SourceButton refs={x.evidence} weak={x.weak} /></li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Not clear from the public pages.</Empty>
                )}
              </div>
              {p.userJourneys?.map((x) => (
                <div key={x.name}>
                  <h4 className="t-label mb-2">{x.name}</h4>
                  <ol className="list-decimal space-y-1 pl-5 text-small leading-relaxed text-ink">{x.steps?.map((st) => <li key={st}>{st}</li>)}</ol>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}

      <Panel title={`Pages we read (${view.pages.length})`}>
        <dl className="space-y-2.5">
          {[...pages.entries()].sort((a, b) => b[1].length - a[1].length).map(([type, list]) => (
            <div key={type} className="grid gap-x-5 gap-y-0.5 text-small sm:grid-cols-[130px_minmax(0,1fr)]">
              <dt className="font-semibold text-heading">{cap(type.replace(/_/g, " "))} <span className="font-normal text-secondary">{list.length}</span></dt>
              <dd className="leading-relaxed text-secondary">
                {list.map((x, i) => (
                  <span key={x.id}>
                    {i > 0 && ", "}
                    <a href={x.url} target="_blank" rel="noopener noreferrer" title={x.title || x.url} className="underline decoration-line-strong underline-offset-4 hover:text-heading hover:decoration-gold">{sitePage(x.url).replace(/ page$/, "")}</a>
                    {x.httpStatus !== 200 && <> <Badge tone="warning">Error {x.httpStatus}</Badge></>}
                    {x.truncated && <> <Badge tone="warning">First part only</Badge></>}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}

function careNotes(view: AssessmentView): string[] {
  const has = new Set(view.capabilities.map((c) => c.key));
  const out: string[] = [];
  if (has.has("lead_capture_forms") || has.has("document_intake")) out.push("Forms collect personal data. Agree a legal reason to process it, how long to keep it, and a data agreement with the AI provider.");
  if (has.has("customer_accounts")) out.push("Customers have accounts. An assistant may only use the signed-in customer's own access, never a shared admin key.");
  if (view.technologies.some((t) => t.category === "payments")) out.push("The site takes payments. Keep AI away from checkout and card data.");
  out.push("Treat everything visitors type as untrusted. Filter what AI returns, and have a person approve any action it takes.");
  out.push("Run AI as its own service beside the website, so the site keeps working if AI is down.");
  return out;
}

/* ------------------------------------------------------------------ Ask the client */

export function Ask({ view }: { view: AssessmentView }) {
  const groups = [
    { title: "About the business", items: view.questions.map((q) => ({ q: q.question, why: q.why as string | null })) },
    ...view.opportunities.map((o) => ({ title: o.title, items: data(o).openQuestions.map((q) => ({ q, why: null })) })),
  ].filter((g) => g.items.length);
  if (!groups.length) return <Callout tone="info">No open questions for this client.</Callout>;
  const text = groups.map((g) => `${g.title}\n${g.items.map((x, i) => `${i + 1}. ${x.q}`).join("\n")}`).join("\n\n");
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="t-card">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-3.5">
          <p className="text-body text-secondary">Bring these to the first call. The answers turn guesses into facts.</p>
          <CopyButton text={text}>Copy all questions</CopyButton>
        </header>
        <div className="divide-y divide-divider">
          {groups.map((g) => (
            <div key={g.title} className="avoid-break grid gap-x-6 gap-y-2.5 px-5 py-4 md:grid-cols-[220px_minmax(0,1fr)]">
              <h3 className="text-small font-bold leading-snug text-heading">{g.title}</h3>
              <ul className="space-y-3">
                {g.items.map((x) => (
                  <li key={x.q} className="text-body leading-snug text-ink">
                    {x.q}
                    {x.why && <span className="mt-0.5 block text-small text-secondary">{x.why}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <Panel title="What a scan can't see">
        <ul className="list-disc space-y-2 pl-5 text-small leading-relaxed text-secondary">
          <li>Anything behind a login, and the client&rsquo;s internal systems and data.</li>
          <li>Pages beyond the {view.pages.length} we read.</li>
          <li>Content that only appears after a page&rsquo;s scripts have run may be missing.</li>
          <li>A source shows that the website says something, not that it is true.</li>
        </ul>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ Proof */

export function Proof({ view, groups }: { view: AssessmentView; groups: SourceGroup[] }) {
  const versions = (view.assessment.versions ?? {}) as Record<string, string>;
  const stats = view.stages.find((s) => s.stage === "opportunities")?.stats as { method?: string; proposed?: number; kept?: number } | undefined;
  const claims = (view.profile?.grounding ?? {}) as { claims?: number; kept?: number };
  const ownRules = stats?.method?.startsWith("local-analyst");
  const triedAi = view.usage.calls > 0;
  return (
    <div className="space-y-4">
      <section className="t-card overflow-hidden">
        <ProofTable groups={groups} total={view.evidence.length} />
      </section>
      <details className="fold t-card">
        <summary className="flex items-center gap-2 px-5 py-3.5 text-body font-semibold text-heading">
          <ChevronIcon size={16} className="chev text-secondary" />
          How this report was made
        </summary>
        <div className="border-t border-divider px-5 py-4 text-small leading-relaxed text-secondary">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Fixed checks found the technology. Fixed rules worked out every score. AI does neither.</li>
            <li>{ownRules ? (triedAi ? "The AI services were not available, so our own rules picked the ideas." : "Our own rules picked the ideas. No AI was used.") : "AI helped pick the ideas, and every claim was checked against the sources."}</li>
            {claims.claims != null && <li>{claims.kept} of {claims.claims} statements about the business had a source and were kept.</li>}
            {stats?.proposed != null && <li>{stats.kept} of {stats.proposed} proposed ideas had enough proof and were kept.</li>}
          </ul>
          {Object.keys(versions).length > 0 && (
            <dl className="mt-4 grid gap-x-6 gap-y-1 border-t border-divider pt-4 font-mono text-micro sm:grid-cols-[max-content_minmax(0,1fr)]">
              {Object.entries(versions).map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-heading">{k}</dt><dd className="break-words">{v}</dd></div>
              ))}
            </dl>
          )}
        </div>
      </details>
    </div>
  );
}
