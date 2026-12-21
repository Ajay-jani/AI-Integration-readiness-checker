import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Aura, BarFill, Reveal } from "@/components/motion";
import { ProgressTracker } from "@/components/progress-tracker";
import { ScoreRing } from "@/components/score-ring";
import type React from "react";
import { ArrowRightIcon, BoltIcon, ChatIcon, CheckIcon, DownloadIcon, GaugeIcon, LayersIcon, SearchIcon, SparkIcon } from "@/components/icons";
import { Badge, ButtonAnchor, ButtonLink, cx } from "@/components/ui";
import { HOW_WE_ADD_IT, type FeatureCard } from "@/lib/report/feature-cards";
import { GROUP_PLAIN, plainDetail, plainItem, platformPhrase, SCORE_PLAIN, SCORE_SCALE, scoreLevel, scoreScale } from "@/lib/report/plain";
import { getPublicReport, type PublicReport } from "@/lib/report/public";
import { getProgress } from "@/lib/report/queries";
import type { Readiness } from "@/lib/scoring/readiness";
import { emailConfigured } from "@/lib/notify/email";
import { LeadForm, WalkthroughButton } from "./forms";

export const metadata = { title: "Your AI Integration Readiness report", robots: { index: false } };
// Submitting the lead step renders the PDF and sends the email after the response.
export const maxDuration = 60;

export default function ScanPage({ params }: PageProps<"/scan/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse rounded-[var(--radius-lg)] bg-surface" aria-label="Loading your scan" />}>
      <ScanContent params={params} />
    </Suspense>
  );
}

async function ScanContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const progress = await getProgress(id);
  if (!progress) notFound();

  if (progress.status === "queued" || progress.status === "running") {
    return (
      <div className="mx-auto max-w-3xl">
        <Stepper step={1} />
        <Reveal as="h1" className="h-display text-center text-[30px] md:text-[40px]">
          Scanning <span className="text-accent">{progress.host}</span>
        </Reveal>
        <p className="mt-3 text-center text-[15.5px] text-secondary">This usually takes about a minute. Keep this tab open: the page updates by itself.</p>
        <div className="mt-8">
          <ProgressTracker id={id} initial={progress} visitor />
        </div>
      </div>
    );
  }

  const r = await getPublicReport(id);
  if (!r) notFound();

  if (r.status === "failed" || !r.readiness) {
    return (
      <div className="mx-auto max-w-2xl text-center">
        <Stepper step={1} failed />
        <h1 className="h-display text-[30px]">We couldn&rsquo;t scan {r.host}</h1>
        <p className="mt-3 text-secondary">{friendlyError(r.error)}</p>
        <ButtonLink href="/#scan" variant="gold" className="mt-6">
          Try another address
        </ButtonLink>
      </div>
    );
  }

  if (!r.unlocked) return <LeadStep r={r} readiness={r.readiness} />;
  return <FullReport r={r} readiness={r.readiness} />;
}

function friendlyError(error: string | null): string {
  if (!error) return "Something went wrong during the scan. Please check the address and try again.";
  if (/time limit/i.test(error)) return error;
  return "We could not read the website. Check that the address is correct and publicly reachable (not behind a login or firewall), then try again.";
}

function Stepper({ step, failed }: { step: 1 | 2 | 3; failed?: boolean }) {
  const steps = ["Scan", "Your details", "Your report"];
  return (
    <ol className="mx-auto mb-8 flex max-w-xl items-center justify-center gap-2 text-[13px]" aria-label="Progress">
      {steps.map((s, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? (failed ? "failed" : "now") : "next";
        return (
          <li key={s} className="flex items-center gap-2" aria-current={state === "now" ? "step" : undefined}>
            <span
              className={cx(
                "grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold",
                state === "done" && "bg-success-fill text-white",
                state === "now" && "bg-gold text-brand-ink",
                state === "failed" && "bg-error-soft text-error",
                state === "next" && "border border-line bg-surface text-muted",
              )}
            >
              {state === "done" ? "✓" : n}
            </span>
            <span className={cx("font-semibold", state === "next" ? "text-muted" : "text-heading")}>{s}</span>
            {n < 3 && <span aria-hidden className="mx-1 h-px w-8 bg-line-strong sm:w-12" />}
          </li>
        );
      })}
    </ol>
  );
}

/** Step 2: score preview + lead form. Feature cards stay locked until the visitor's details are saved. */
function LeadStep({ r, readiness }: { r: PublicReport; readiness: Readiness }) {
  const platform = readiness.signals.find((g) => g.key === "platform")?.items.find((i) => i.status === "found");
  return (
    <div className="mx-auto max-w-5xl">
      <Stepper step={2} />
      <Reveal as="h1" className="h-display text-center text-[30px] md:text-[42px]">
        Your scan of <span className="text-accent">{r.host}</span> is ready
      </Reveal>
      <p className="mx-auto mt-3 max-w-xl text-center text-secondary">
        Add your name and email to see the full report
        {emailConfigured() ? <>. We&rsquo;ll also email you the complete audit as a PDF.</> : <> and download the complete audit as a PDF.</>}
      </p>
      <div className="mt-10 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Reveal r={1} className="panel-warm aura-host relative overflow-hidden p-6 md:p-8">
          <Aura opacity={0.3} />
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <ScoreRing score={readiness.score} />
            <div>
              <p className="eyebrow">Your AI readiness score</p>
              <p className="h-section mt-1 text-[24px]" style={{ color: scoreScale(readiness.score).text }}>
                {scoreScale(readiness.score).heading}
              </p>
              <p className="mt-2 text-[14.5px] text-secondary">{scoreScale(readiness.score).summary}</p>
              {platform && (
                <p className="mt-3 text-[14px]">
                  Your website runs on: <strong className="text-heading">{platformPhrase(platform)}</strong>
                </p>
              )}
            </div>
          </div>
          <div className="mt-7 border-t border-[#f0dfb4] pt-5">
            <p className="font-semibold text-heading">
              {r.cardCount ? `We found ${r.cardCount} AI idea${r.cardCount === 1 ? "" : "s"} that fit your website` : "Your score breakdown and findings are ready"}
            </p>
            <div className="mt-3 space-y-2.5" aria-hidden>
              {Array.from({ length: Math.max(1, r.cardCount) }).map((_, i) => (
                <div key={i} className="locked-card flex items-center gap-3 rounded-full border border-line bg-white px-4 py-3">
                  <span className="h-6 w-6 rounded-full bg-gold" />
                  <span className="h-3 w-2/3 rounded bg-surface-sunken" />
                </div>
              ))}
            </div>
          </div>
        </Reveal>
        <Reveal r={2} className="rounded-[var(--radius-lg)] border border-line bg-surface p-6 shadow-card md:p-8">
          <h2 className="h-section text-[20px]">{emailConfigured() ? "Where should we send your report?" : "Unlock your full report"}</h2>
          <p className="mb-5 mt-1 text-[14.5px] text-secondary">Takes 10 seconds. No spam.</p>
          <LeadForm id={r.id} emailOn={emailConfigured()} />
        </Reveal>
      </div>
    </div>
  );
}

/** Step 3: the report (plan §2). Answer first, then the ideas, then how the score was worked out. Plain words only. */
function FullReport({ r, readiness }: { r: PublicReport; readiness: Readiness }) {
  const emailOn = emailConfigured();
  const emailNote =
    emailOn && r.lead?.emailStatus === "sent"
      ? `A copy was emailed to ${r.lead.email}.`
      : emailOn && r.lead?.emailStatus === "pending"
        ? `We're emailing a copy to ${r.lead.email}.`
        : null;
  const platform = readiness.signals.find((g) => g.key === "platform")?.items.find((i) => i.status === "found");
  const pages = `${r.pagesAnalysed} page${r.pagesAnalysed === 1 ? "" : "s"}`;
  return (
    <div id="report" className="scroll-mt-32">
      <Stepper step={3} />
      <header className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <Reveal as="p" dir="left" className="eyebrow-pill mb-4">
            Your AI readiness report
          </Reveal>
          <Reveal as="h1" r={1} className="h-display break-words text-[32px] md:text-[46px]">
            {r.businessName ?? r.host}
          </Reveal>
          <Reveal as="p" r={2} className="mt-2 text-[15px] text-secondary">
            {r.host} · We read {pages} of your public website{r.objectiveLabel ? ` · Your goal: ${r.objectiveLabel.toLowerCase()}` : ""}
          </Reveal>
        </div>
        <Reveal r={3} className="flex flex-col items-start gap-2 md:items-end">
          <ButtonAnchor href={`/scan/${r.id}/pdf`} variant="secondary" icon={<DownloadIcon />}>
            Download PDF
          </ButtonAnchor>
          {emailNote && <p className="text-[13.5px] text-secondary">{emailNote}</p>}
        </Reveal>
      </header>

      <div className="space-y-14">
        <AtAGlance r={r} readiness={readiness} platform={platformPhrase(platform)} />
        <CardsSection cards={r.cards} />
        <ScoreSection readiness={readiness} />
        <SignalsSection readiness={readiness} />

        <Reveal as="section" className="panel-dark aura-host relative overflow-hidden p-7 md:p-10" aria-labelledby="cta-title">
          <Aura opacity={0.35} />
          <div className="grid gap-6 md:grid-cols-[1.3fr_1fr] md:items-center">
            <div>
              <h2 id="cta-title" className="h-display text-[26px] text-white md:text-[34px]">
                Want to see one working on <span className="text-gold">your</span> site?
              </h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-[#e4dfd5]">
                Press the button and our team will get in touch to show you a live demo, or walk you through how we&rsquo;d add it. Free, and no obligation.
              </p>
            </div>
            <WalkthroughButton id={r.id} alreadyRequested={Boolean(r.lead?.walkthroughRequested)} />
          </div>
        </Reveal>

        <p className="mx-auto max-w-3xl text-center text-[14px] leading-relaxed text-secondary">
          These ideas are based only on your public pages, so think of them as a strong starting point, not a full audit. We never log in or change anything on your site.{" "}
          <Link href="/#scan" className="font-semibold text-gold-text underline underline-offset-4">
            Check another website
          </Link>
        </p>
      </div>
    </div>
  );
}

/** The answer in one card: score, verdict and three plain facts. */
function AtAGlance({ r, readiness, platform }: { r: PublicReport; readiness: Readiness; platform: string }) {
  const quickest = r.cards[0];
  const facts: { icon: React.ReactNode; label: string; value: string }[] = [
    { icon: <LayersIcon />, label: "Your website runs on", value: platform },
    { icon: <SparkIcon />, label: "AI ideas that fit", value: r.cards.length ? `${r.cards.length} idea${r.cards.length === 1 ? "" : "s"}, explained below` : "None met our evidence bar yet" },
    { icon: <BoltIcon />, label: "Best place to start", value: quickest ? quickest.title : "A short walkthrough with our team" },
  ];
  return (
    <Reveal as="section" aria-labelledby="glance-title" className="panel-warm aura-host relative overflow-hidden p-6 md:p-9">
      <Aura opacity={0.3} />
      <div className="grid items-center gap-8 lg:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center text-center">
          <ScoreRing score={readiness.score} size={176} label="AI readiness score" />
          <p className="mt-2 text-[13.5px] font-semibold text-secondary">AI readiness score</p>
          <ScoreLegend score={readiness.score} />
        </div>
        <div>
          <h2 id="glance-title" className="h-display text-[26px] md:text-[32px]" style={{ color: scoreScale(readiness.score).text }}>
            {scoreScale(readiness.score).heading}
          </h2>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink">{scoreScale(readiness.score).summary}</p>
          <dl className="mt-6 grid gap-3 sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="rounded-[18px] border border-[#f0dfb4] bg-white/80 p-4">
                <dt className="flex items-center gap-2 text-[13px] font-semibold text-secondary">
                  <span className="text-gold-text">{f.icon}</span>
                  {f.label}
                </dt>
                <dd className="mt-1.5 text-[15.5px] font-semibold leading-snug text-heading">{f.value}</dd>
              </div>
            ))}
          </dl>
          {r.cards.length > 0 && (
            <a href="#ideas" className="mt-5 inline-flex items-center gap-1.5 text-[15px] font-semibold text-gold-text underline-offset-4 hover:underline">
              See your AI ideas <ArrowRightIcon size={16} />
            </a>
          )}
        </div>
      </div>
    </Reveal>
  );
}

/** PageSpeed-style key under the score, so the colours explain themselves. The visitor's own band is bold. */
function ScoreLegend({ score }: { score: number }) {
  const mine = scoreScale(score).key;
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[12px] text-secondary" aria-label="Score colours">
      {[...SCORE_SCALE].reverse().map((s) => (
        <li key={s.key} className={cx("flex items-center gap-1.5", s.key === mine && "font-bold text-heading")}>
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
          {s.range}
        </li>
      ))}
    </ul>
  );
}

function SectionHead({ title, sub, label }: { title: string; sub?: string; label?: string }) {
  return (
    <Reveal className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
      <div>
        <h2 className="h-display text-[26px] md:text-[32px]">{title}</h2>
        {sub && <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-secondary">{sub}</p>}
      </div>
      {label && (
        <Badge tone="info" title="Where this came from">
          {label}
        </Badge>
      )}
    </Reveal>
  );
}

function ScoreSection({ readiness }: { readiness: Readiness }) {
  return (
    <section aria-labelledby="score-title">
      <h2 id="score-title" className="sr-only">
        How we worked out your score
      </h2>
      <SectionHead title="How we worked out your score" sub="Your score adds up five things that make AI easy to add without rebuilding your website." label="Checked by our software" />
      <Reveal className="rounded-[var(--radius-lg)] border border-line bg-surface p-6 shadow-card md:p-8">
        <ul className="divide-y divide-divider">
          {readiness.components.map((c) => {
            const plain = SCORE_PLAIN[c.key];
            const lv = scoreLevel(c.points, c.max);
            return (
              <li key={c.key} className="py-5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <p className="text-[16.5px] font-semibold text-heading">{plain?.label ?? c.label}</p>
                  <div className="flex items-center gap-3">
                    <Badge tone={lv.tone}>{lv.word}</Badge>
                    <p className="text-[15px] font-semibold tabular-nums text-heading">
                      {c.points}
                      <span className="font-normal text-secondary"> of {c.max} points</span>
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                  <BarFill value={Math.round((c.points / c.max) * 100)} className="h-full rounded-full" color={scoreScale(Math.round((c.points / c.max) * 100)).color} />
                </div>
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink">{plain?.[lv.key] ?? c.reasons.join(" ")}</p>
                {plain && c.reasons.length > 0 && (
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[13.5px] font-semibold text-gold-text">Technical detail</summary>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-secondary">{c.reasons.join(" ")}</p>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </Reveal>
    </section>
  );
}

const GROUP_ICON: Record<string, React.ReactNode> = {
  platform: <LayersIcon />,
  chat_support: <ChatIcon />,
  search_forms: <SearchIcon />,
  structured_data: <GaugeIcon />,
};

function SignalsSection({ readiness }: { readiness: Readiness }) {
  return (
    <section aria-labelledby="signals-title">
      <h2 id="signals-title" className="sr-only">
        What we found on your site
      </h2>
      <SectionHead title="What we found on your site" sub="A green tick means we found it. Grey means we didn't see it on your public pages." label="Checked by our software" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {readiness.signals.map((g, i) => (
          <Reveal key={g.key} r={i} className="card-lift rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-[15.5px] font-semibold text-heading">
              <span className="text-gold-text">{GROUP_ICON[g.key]}</span>
              {GROUP_PLAIN[g.key] ?? g.label}
            </h3>
            <ul className="mt-3.5 space-y-2.5">
              {g.items.map((it) => (
                <li key={it.label} className={cx("flex items-start gap-2.5 text-[15px] leading-snug", it.status === "found" ? "text-heading" : "text-secondary")}>
                  <span aria-hidden className={cx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full", it.status === "found" ? "bg-success-soft text-success" : "bg-surface-sunken text-muted")}>
                    {it.status === "found" ? <CheckIcon size={13} strokeWidth={2.6} /> : <span className="h-0.5 w-2 rounded bg-current" />}
                  </span>
                  <span>
                    {plainItem(it.label)}
                    {it.detail && <span className="text-secondary"> · {plainDetail(it.detail)}</span>}
                    {it.status === "found" && it.certainty && it.certainty !== "confirmed" && <span className="text-[13px] text-secondary"> · {it.certainty === "inferred" ? "likely" : "possibly"}</span>}
                    <span className="sr-only">{it.status === "found" ? " — found" : " — not found"}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function CardsSection({ cards }: { cards: FeatureCard[] }) {
  const source = cards.some((c) => c.source === "ai") ? "Suggested by AI, checked against your site" : "Suggested by our rules, checked against your site";
  return (
    <section id="ideas" aria-labelledby="cards-title" className="scroll-mt-32">
      <h2 id="cards-title" className="sr-only">
        Your AI ideas
      </h2>
      <SectionHead title="AI ideas that fit your website" sub="Quickest wins first. Each one works with the website you already have, so there's no rebuild." label={cards.length ? source : undefined} />
      {cards.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {cards.map((c, i) => (
            <Reveal as="article" key={c.id} r={i} className="card-lift flex flex-col rounded-[22px] border border-line bg-surface p-6 shadow-card md:p-7">
              <div className="flex items-start gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-[15px] font-bold text-brand-ink">{i + 1}</span>
                <div className="min-w-0">
                  <h3 className="h-section text-[20px]">{c.title}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={c.effort === "small" ? "success" : c.effort === "medium" ? "gold" : "neutral"}>{c.effortLabel}</Badge>
                    <Badge tone="neutral">{c.connectionLabel}</Badge>
                    {c.matchesObjective && <Badge tone="info">Matches your goal</Badge>}
                  </div>
                </div>
              </div>
              <dl className="mt-5 space-y-4 text-[15.5px] leading-relaxed">
                <div>
                  <dt className="font-semibold text-heading">What it does</dt>
                  <dd className="mt-0.5 text-ink">{c.whatItDoes}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-heading">What you gain</dt>
                  <dd className="mt-0.5 text-ink">{c.businessValue}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-heading">How we&rsquo;d add it</dt>
                  <dd className="mt-0.5 text-ink">{HOW_WE_ADD_IT[c.connection]}</dd>
                </div>
              </dl>
              {c.basedOn.length > 0 && (
                <div className="mt-auto pt-5">
                  <div className="rounded-[16px] bg-surface-warm px-4 py-3">
                    <p className="text-[13.5px] font-semibold text-heading">Why we suggest this</p>
                    <ul className="mt-1.5 space-y-1">
                      {c.basedOn.map((b) => (
                        <li key={b.ref} className="flex items-start gap-2 text-[14px] text-ink">
                          <CheckIcon size={15} className="mt-0.5 shrink-0 text-success" strokeWidth={2.4} />
                          {b.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </Reveal>
          ))}
        </div>
      ) : (
        <Reveal className="panel-warm p-6 text-[16px] leading-relaxed text-ink">
          We didn&rsquo;t find an AI idea we could back up with what&rsquo;s on your public pages yet. That&rsquo;s an honest result: we only suggest what the evidence supports. Our team can look deeper with you in a free walkthrough.
        </Reveal>
      )}
    </section>
  );
}
