import { FitAddress } from "@/components/fit-address";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Aura, Reveal } from "@/components/motion";
import { ProgressTracker } from "@/components/progress-tracker";
import { ScoreParts } from "@/components/score-parts";
import { ScoreRing } from "@/components/score-ring";
import { TopOnStep } from "@/components/top-on-step";
import type React from "react";
import { ArrowRightIcon, BoltIcon, ChatIcon, CheckIcon, DownloadIcon, GaugeIcon, LayersIcon, SearchIcon, SparkIcon } from "@/components/icons";
import { Badge, ButtonAnchor, ButtonLink, cx } from "@/components/ui";
import type { FeatureCard } from "@/lib/report/feature-cards";
import { missingText, pagesReadText, GROUP_PLAIN, partPercent, plainDetail, plainItem, platformPhrase, SCORE_PLAIN, scoreColor, scoreLevel, scoreScale, scoreSentence, strongestFirst } from "@/lib/report/plain";
import { getPublicReport, type PublicReport } from "@/lib/report/public";
import { getProgress, publicProgress } from "@/lib/report/queries";
import type { Readiness } from "@/lib/scoring/readiness";
import { emailConfigured } from "@/lib/notify/email";
import { LeadForm, WalkthroughButton } from "./forms";

export const metadata = { title: "Your AI Integration Readiness report", robots: { index: false } };
// Submitting the details renders the PDF and sends the email after the response.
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

  const r = await getPublicReport(id);
  if (!r) notFound();

  if (progress.status === "queued" || progress.status === "running") {
    return (
      <div className="mx-auto max-w-3xl">
        <Stepper id={id} step={2} />
        <Reveal as="h1" className="h-display text-center text-title">
          Scanning
          <HostLine host={progress.host} />
        </Reveal>
        <p className="mt-3 text-center text-body text-secondary">Your score usually appears within a minute. The AI ideas can take up to 5 minutes, because each one is checked against your site. Keep this tab open: the page updates by itself.</p>
        {r.readiness && <EarlyScore readiness={r.readiness} />}
        <div className="mt-8">
          <ProgressTracker id={id} initial={publicProgress(progress)} visitor />
        </div>
      </div>
    );
  }

  // No score means nothing could be read. A scan that stopped later still shows what is ready (see ideasUnfinished).
  if (!r.readiness) {
    return (
      <div className="mx-auto max-w-2xl text-center">
        <Stepper id={id} step={2} failed />
        <h1 className="h-display text-title">
          We couldn&rsquo;t read
          <HostLine host={r.host} />
        </h1>
        <p className="mt-3 text-secondary">{friendlyError(r)}</p>
        <ButtonLink href="/#scan" variant="gold" className="mt-6">
          Try another address
        </ButtonLink>
      </div>
    );
  }

  return <FullReport r={r} readiness={r.readiness} />;
}

/** The website address on its own line in a centred page title, in brand gold. */
function HostLine({ host }: { host: string }) {
  return (
    <span className="brand-gold mt-1.5 block">
      <FitAddress text={host} />
    </span>
  );
}

/** Never shows the technical message: that one is for the team, in /admin. */
function friendlyError({ status, error }: PublicReport): string {
  if (status !== "failed") return "Your website opened, but we found almost no text on its pages. That happens when a site only shows its text after it has loaded in a browser. We give no score, because it would be a guess. Our team can check your site by hand: use \u201cTalk to an expert\u201d below.";
  if (error && /time limit/i.test(error)) return "Your website answered too slowly for us to finish. Please try again in a few minutes.";
  if (error && /refused our scanner \(HTTP 429\)/.test(error)) return "Your website asked us to slow down, because it received too many requests. Please try again in a few minutes.";
  if (error && /refused our scanner/.test(error)) return "Your website is online, but its security settings block automated tools like ours, so we could not read any page. That is common, and it does not mean something is wrong with your site. We give no score, because it would be a guess. Our team can check your site by hand: use \u201cTalk to an expert\u201d below.";
  if (error && /answered with an error page/.test(error)) return "This address opened an error page instead of your website. Check that the address is correct, then try again.";
  return "We could not read the website. Check that the address is correct and publicly reachable (not behind a login or firewall), then try again.";
}

function Stepper({ id, step, failed }: { id: string; step: 1 | 2 | 3; failed?: boolean }) {
  const steps = ["Your website", "Scan", "Your report"];
  return (
    <ol className="mx-auto mb-8 flex max-w-xl items-center justify-center gap-1.5 text-caption sm:gap-2" aria-label="Progress">
      {steps.map((s, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? (failed ? "failed" : "now") : "next";
        return (
          <li key={s} className="flex items-center gap-1.5 sm:gap-2" aria-current={state === "now" ? "step" : undefined}>
            <span
              className={cx(
                "grid h-7 w-7 shrink-0 place-items-center rounded-full text-caption font-bold",
                state === "done" && "bg-success-fill text-white",
                state === "now" && "bg-gold text-brand-ink",
                state === "failed" && "bg-error-soft text-error",
                state === "next" && "border border-line bg-surface text-muted",
              )}
            >
              {state === "done" ? "✓" : n}
            </span>
            <span className={cx("font-semibold min-[380px]:whitespace-nowrap", state === "next" ? "text-muted" : "text-heading")}>{s}</span>
            {n < 3 && <span aria-hidden className="h-px w-3 shrink-0 bg-line-strong sm:mx-1 sm:w-12" />}
          </li>
        );
      })}
      <TopOnStep id={id} step={step} />
    </ol>
  );
}

/** While the AI ideas are prepared: the score, which is known within seconds of reading the pages. */
function EarlyScore({ readiness }: { readiness: Readiness }) {
  const platform = readiness.signals.find((g) => g.key === "platform")?.items.find((i) => i.status === "found");
  return (
    <section aria-labelledby="early-title" className="panel-warm relative mt-8 flex flex-col items-center gap-6 overflow-hidden p-6 text-center sm:flex-row sm:text-left md:p-8">
      <ScoreRing score={readiness.score} label="AI readiness score" />
      <div>
        <p className="eyebrow">Your score is ready</p>
        <h2 id="early-title" className="h-section mt-1 text-section" style={{ color: scoreColor(readiness.score).stroke }}>
          {scoreScale(readiness.score).heading}
        </h2>
        <p className="mt-2 text-body text-secondary">{scoreScale(readiness.score).summary}</p>
        {platform && (
          <p className="mt-3 text-small">
            Your website runs on: <strong className="text-heading">{platformPhrase(platform)}</strong>
          </p>
        )}
        <p className="mt-3 text-small font-semibold text-heading">Still to come: your AI ideas. They open here by themselves.</p>
      </div>
    </section>
  );
}

/** After the ideas: name and email, only for the PDF and a demo. The report itself is open to everyone. */
function KeepSection({ r }: { r: PublicReport }) {
  const emailOn = emailConfigured();
  if (r.pdfReady) {
    const note = r.lead?.emailStatus === "sent" ? `We also emailed a copy to ${r.lead.email}.` : emailOn && r.lead?.emailStatus === "pending" ? `We're also emailing a copy to ${r.lead.email}.` : "Keep it, or share it with your team.";
    return (
      <section id="keep" role="status" className="panel-warm flex scroll-mt-32 flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between md:p-8">
        <div>
          <h2 className="h-section text-card">Your PDF is ready</h2>
          <p className="mt-1 text-body text-secondary">{note}</p>
        </div>
        <ButtonAnchor href={`/scan/${r.id}/pdf`} variant="gold" icon={<DownloadIcon />}>
          Download PDF
        </ButtonAnchor>
      </section>
    );
  }
  return (
    <section id="keep" aria-labelledby="keep-title" className="grid scroll-mt-32 gap-6 rounded-[var(--radius-lg)] border border-line bg-surface p-6 shadow-card md:p-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
      <div>
        <h2 id="keep-title" className="h-display text-section">Keep this report</h2>
        <p className="mt-2 text-lead leading-relaxed text-secondary">
          Get everything on this page as a PDF{emailOn ? ", also sent to your email" : ""}. Would you like to see an idea working on your own site? Ask for a free demo at the same time.
        </p>
      </div>
      <LeadForm id={r.id} emailOn={emailOn} />
    </section>
  );
}

/** Step 3: the report (plan §2). Answer first, then the ideas, then the PDF, then how the score was worked out. Plain words only. */
function FullReport({ r, readiness }: { r: PublicReport; readiness: Readiness }) {
  const platform = readiness.signals.find((g) => g.key === "platform")?.items.find((i) => i.status === "found");
  return (
    <div id="report" className="scroll-mt-32">
      <Stepper id={r.id} step={3} />
      <header className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 md:flex-1">
          <Reveal as="p" dir="left" className="eyebrow-pill mb-4">
            Your AI readiness report
          </Reveal>
          <Reveal as="h1" r={1} className="h-display break-words text-title">
            {r.businessName ?? <FitAddress text={r.host} large />}
          </Reveal>
          <Reveal as="p" r={2} className="mt-2 break-words text-body text-secondary">
            {r.host} · {pagesReadText(r.pagesAnalysed, r.sitemap)}{r.objectiveLabel ? ` · Your goal: ${r.objectiveLabel.toLowerCase()}` : ""}
          </Reveal>
        </div>
        <Reveal r={3} className="flex flex-col items-start gap-2 md:items-end">
          <ButtonAnchor href={r.pdfReady ? `/scan/${r.id}/pdf` : "#keep"} variant="secondary" icon={<DownloadIcon />}>
            {r.pdfReady ? "Download PDF" : "Get the PDF"}
          </ButtonAnchor>
        </Reveal>
      </header>

      <div className="space-y-[var(--section-gap)]">
        <AtAGlance r={r} readiness={readiness} platform={platformPhrase(platform)} />
        <CardsSection cards={r.cards} unfinished={r.ideasUnfinished} />
        <KeepSection r={r} />
        <ScoreSection readiness={readiness} />
        <SignalsSection readiness={readiness} />

        {/* Closing call to action, matched to the website health checker: corner glow, dot pattern, label, action on the right */}
        <Reveal as="section" className="cta-panel p-7 sm:p-10 lg:px-12 lg:py-11" aria-labelledby="cta-title">
          <div className="grid items-center gap-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12">
            <div className="max-w-[620px]">
              <p className="cta-label">Encircle AI integration service</p>
              <h2 id="cta-title" className="mt-4 text-balance text-title font-extrabold leading-[1.04] tracking-[-0.04em] text-white">
                Want to see one working on <span className="text-gold">your</span> site?
              </h2>
              <p className="mt-3.5 text-lead leading-[1.65] text-inverse-soft">
                Ask for a demo and our team will get in touch to show you one live, or explain how we&rsquo;d add it. Free, and no obligation.
              </p>
            </div>
            {r.lead ? (
              <WalkthroughButton id={r.id} alreadyRequested={r.lead.walkthroughRequested} />
            ) : (
              <ButtonAnchor href="#keep" variant="gold">
                Ask for a free demo
              </ButtonAnchor>
            )}
          </div>
        </Reveal>
      </div>

      <p className="mx-auto mt-7 max-w-3xl text-center text-small leading-relaxed text-secondary">
        These ideas are based only on your public pages, so think of them as a strong starting point, not a full audit. We never log in or change anything on your site.{" "}
        <Link href="/#scan" className="font-semibold text-gold-text underline underline-offset-4">
          Check another website
        </Link>
      </p>
    </div>
  );
}

/** The answer in one card: score, verdict and three plain facts. */
function AtAGlance({ r, readiness, platform }: { r: PublicReport; readiness: Readiness; platform: string }) {
  const quickest = r.cards[0];
  const facts: { icon: React.ReactNode; label: string; value: string }[] = [
    { icon: <LayersIcon />, label: "Your website runs on", value: platform },
    { icon: <SparkIcon />, label: "AI ideas that fit", value: r.cards.length ? `${r.cards.length} idea${r.cards.length === 1 ? "" : "s"}, explained below` : r.ideasUnfinished ? "Not finished this time" : "None we could back up yet" },
    { icon: <BoltIcon />, label: "Best place to start", value: quickest ? quickest.title : "A short talk with our team" },
  ];
  return (
    <Reveal as="section" aria-labelledby="glance-title" className="panel-warm aura-host relative overflow-hidden p-6 md:p-9">
      <Aura opacity={0.3} />
      <div className="grid items-center gap-8 lg:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center text-center">
          <ScoreRing score={readiness.score} size={176} label="AI readiness score" />
          <p className="mt-2 text-small font-semibold text-secondary">AI readiness score</p>
        </div>
        <div>
          <h2 id="glance-title" className="h-display text-section" style={{ color: scoreColor(readiness.score).stroke }}>
            {scoreScale(readiness.score).heading}
          </h2>
          <p className="mt-2 max-w-2xl text-lead leading-relaxed text-ink">{scoreScale(readiness.score).summary}</p>
          <dl className="mt-6 grid gap-3 sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="rounded-[var(--radius-card)] border border-line-gold bg-white/80 p-4">
                <dt className="flex items-center gap-2 text-caption font-semibold text-secondary">
                  <span className="text-gold-line">{f.icon}</span>
                  {f.label}
                </dt>
                <dd className="mt-1.5 text-body font-semibold leading-snug text-heading">{f.value}</dd>
              </div>
            ))}
          </dl>
          {r.cards.length > 0 && (
            <a href="#ideas" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-body font-semibold text-gold-text underline-offset-4 hover:underline">
              See your AI ideas <ArrowRightIcon size={16} />
            </a>
          )}
        </div>
      </div>
    </Reveal>
  );
}

function SectionHead({ title, sub, label }: { title: string; sub?: string; label?: string }) {
  return (
    <Reveal className="mb-6 flex flex-col items-start gap-2 md:flex-row md:items-end md:justify-between">
      <div>
        <h2 className="h-display text-section">{title}</h2>
        {sub && <p className="mt-2 max-w-2xl text-lead leading-relaxed text-secondary">{sub}</p>}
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
      <Reveal className="rounded-[var(--radius-lg)] border border-line bg-surface p-4 shadow-card md:p-6">
        <ScoreParts
          parts={strongestFirst(readiness.components).map((c) => {
            const plain = SCORE_PLAIN[c.key];
            const lv = scoreLevel(c.points, c.max);
            const pct = partPercent(c);
            const color = scoreColor(pct); // same colour for the label and its bar
            return { key: c.key, label: plain?.label ?? c.label, word: lv.word, points: c.points, max: c.max, pct, bar: color.stroke, ink: color.text, sentence: scoreSentence(c) };
          })}
        />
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
      <SectionHead title="What we found on your site" sub="A green tick means we found it. Grey means we didn't see it on the pages we read." label="Checked by our software" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {readiness.signals.map((g, i) => (
          <Reveal key={g.key} r={i} className="card-lift rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-body font-semibold text-heading">
              <span className="ec-tile ec-icon h-8 w-8 rounded-[var(--radius-sm)]">{GROUP_ICON[g.key]}</span>
              {GROUP_PLAIN[g.key] ?? g.label}
            </h3>
            <ul className="mt-3.5 space-y-2.5">
              {g.items.map((it) => (
                <li key={it.label} className={cx("flex items-start gap-2.5 text-body leading-snug", it.status === "found" ? "text-heading" : "text-secondary")}>
                  <span aria-hidden className={cx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full", it.status === "found" ? "bg-success-soft text-success" : "bg-surface-sunken text-muted")}>
                    {it.status === "found" ? <CheckIcon size={13} strokeWidth={2.6} /> : <span className="h-0.5 w-2 rounded bg-current" />}
                  </span>
                  <span>
                    {plainItem(it.label)}
                    {it.detail && <span className="text-secondary"> · {plainDetail(it.detail)}</span>}
                    {it.status === "found" && it.certainty && it.certainty !== "confirmed" && <span className="text-caption text-secondary"> · {it.certainty === "inferred" ? "likely" : "possibly"}</span>}
                    {it.status === "found" ? <span className="sr-only"> - found</span> : <span className="text-caption text-secondary"> {missingText(it.label)}</span>}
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

function CardsSection({ cards, unfinished }: { cards: FeatureCard[]; unfinished: boolean }) {
  const source = cards.some((c) => c.source === "ai") ? "Suggested by AI, checked against your site" : "Suggested by our rules, checked against your site";
  return (
    <section id="ideas" aria-labelledby="cards-title" className="scroll-mt-32">
      <h2 id="cards-title" className="sr-only">
        Your AI ideas
      </h2>
      <SectionHead title="AI ideas that fit your website" sub={cards.length ? "Quickest wins first. Each one works with the website you already have, so there's no rebuild." : undefined} label={cards.length ? source : undefined} />
      {cards.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {cards.map((c, i) => (
            <Reveal as="article" key={c.id} r={i} className="card-lift flex flex-col rounded-[var(--radius-lg)] border border-line bg-surface p-6 shadow-card md:p-7">
              <div className="flex items-start gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-body font-bold text-brand-ink">{i + 1}</span>
                <div className="min-w-0">
                  <h3 className="h-section text-card">{c.title}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={c.effort === "small" ? "success" : c.effort === "medium" ? "gold" : "neutral"}>{c.effortLabel}</Badge>
                    <Badge tone="neutral">{c.connectionLabel}</Badge>
                    {c.matchesObjective && <Badge tone="info">Matches your goal</Badge>}
                  </div>
                </div>
              </div>
              <dl className="mt-5 space-y-4 text-body leading-relaxed">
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
                  <dd className="mt-0.5 text-ink">{c.howWeAddIt}</dd>
                </div>
              </dl>
              {c.basedOn.length > 0 && (
                <div className="mt-auto pt-5">
                  <div className="rounded-[var(--radius-card)] bg-surface-warm px-4 py-3">
                    <p className="text-small font-semibold text-heading">Why we suggest this</p>
                    <ul className="mt-1.5 space-y-1">
                      {c.basedOn.map((b) => (
                        <li key={b.ref} className="flex items-start gap-2 text-small text-ink">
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
      ) : unfinished ? (
        <div className="panel-warm p-6 text-lead leading-relaxed text-ink">
          <p>Your score is ready, but the AI ideas did not finish in time. That is on our side, not your website&rsquo;s.</p>
          <ButtonLink href="/#scan" variant="gold" className="mt-4">
            Scan again
          </ButtonLink>
        </div>
      ) : (
        <Reveal className="panel-warm p-6 text-lead leading-relaxed text-ink">
          We didn&rsquo;t find an AI idea we could back up with what&rsquo;s on your public pages yet. That&rsquo;s an honest result: we only suggest what the evidence supports. Our team can look deeper with you in a free call.
        </Reveal>
      )}
    </section>
  );
}
