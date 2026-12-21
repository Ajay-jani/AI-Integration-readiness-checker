import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Aura, BarFill, Reveal } from "@/components/motion";
import { ProgressTracker } from "@/components/progress-tracker";
import { ScoreRing } from "@/components/score-ring";
import { Badge, ButtonLink, cx } from "@/components/ui";
import type { FeatureCard } from "@/lib/report/feature-cards";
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
        <p className="mt-3 text-center text-secondary">This usually takes under a minute. You can keep this tab open — the page updates by itself.</p>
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
                "grid h-7 w-7 place-items-center rounded-full font-mono text-[12px] font-bold",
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
              <p className="eyebrow">Integration Readiness Score</p>
              <p className="h-section mt-1 text-[24px]">{readiness.bandLabel}</p>
              <p className="mt-2 text-[14.5px] text-secondary">{readiness.bandSummary}</p>
              {platform && (
                <p className="mt-3 text-[14px]">
                  {platform.certainty === "possible" ? "Platform (not confirmed): possibly " : platform.certainty === "inferred" ? "Platform detected (likely): " : "Platform detected: "}
                  <strong className="text-heading">{platform.label}</strong>
                </p>
              )}
            </div>
          </div>
          <div className="mt-7 border-t border-[#f0dfb4] pt-5">
            <p className="font-semibold text-heading">
              {r.cardCount ? `We found ${r.cardCount} AI upgrade${r.cardCount === 1 ? "" : "s"} that fit your site` : "Your detected signals and score breakdown are ready"}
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
          <h2 className="h-section text-[20px]">Where should we send your audit?</h2>
          <p className="mb-5 mt-1 text-[14px] text-secondary">Takes 10 seconds. No spam.</p>
          <LeadForm id={r.id} emailOn={emailConfigured()} />
        </Reveal>
      </div>
    </div>
  );
}

/** Step 3: the report (plan §2). */
function FullReport({ r, readiness }: { r: PublicReport; readiness: Readiness }) {
  const emailNote =
    r.lead?.emailStatus === "sent"
      ? `The full audit PDF was emailed to ${r.lead.email}.`
      : r.lead?.emailStatus === "pending"
        ? `We're emailing the full audit to ${r.lead?.email}.`
        : "Download the full audit as a PDF below.";
  return (
    <div id="report" className="scroll-mt-32">
      <Stepper step={3} />
      <header className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <Reveal as="p" dir="left" className="eyebrow-pill mb-4">
            AI Integration Readiness report
          </Reveal>
          <Reveal as="h1" r={1} className="h-display text-[32px] md:text-[46px]">
            {r.businessName ?? r.host}
          </Reveal>
          <Reveal as="p" r={2} className="mt-2 text-[14px] text-secondary">
            <span className="font-mono">{r.url}</span> · {r.pagesAnalysed} public pages read{r.objectiveLabel ? ` · Goal: ${r.objectiveLabel}` : ""}
          </Reveal>
        </div>
        <Reveal r={3} className="flex flex-col items-start gap-2 md:items-end">
          <a href={`/scan/${r.id}/pdf`} className="btn btn--outline">
            Download PDF
          </a>
          <p className="text-[12.5px] text-muted">{emailNote}</p>
        </Reveal>
      </header>

      <div className="space-y-12">
        <ScoreSection readiness={readiness} />
        <SignalsSection readiness={readiness} />
        <CardsSection cards={r.cards} />

        <Reveal as="section" className="panel-dark aura-host relative overflow-hidden p-7 md:p-10" aria-labelledby="cta-title">
          <Aura opacity={0.35} />
          <div className="grid gap-6 md:grid-cols-[1.3fr_1fr] md:items-center">
            <div>
              <h2 id="cta-title" className="h-display text-[26px] text-white md:text-[34px]">
                See one of these working on <span className="text-gold">your</span> site
              </h2>
              <p className="mt-3 text-[15px] text-[#d9d4ca]">We&rsquo;ll send your scanned address and these findings to the Encircle AI Integration &amp; App Modernization team, who will arrange a live prototype or an integration walkthrough.</p>
            </div>
            <WalkthroughButton id={r.id} alreadyRequested={Boolean(r.lead?.walkthroughRequested)} />
          </div>
        </Reveal>

        <p className="mx-auto max-w-3xl text-center text-[13px] text-muted">
          These are likely opportunities based on public pages, not a full audit. We never log in, read back-end systems, code or databases, or reach private or internal addresses. Every recommendation is tied to a detected signal or a page we actually read.{" "}
          <Link href="/#scan" className="font-semibold text-gold-text underline-offset-4 hover:underline">
            Scan another site
          </Link>
        </p>
      </div>
    </div>
  );
}

function SectionHead({ eyebrow, title, sub, label }: { eyebrow: string; title: string; sub?: string; label: string }) {
  return (
    <Reveal className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="eyebrow mb-1.5">{eyebrow}</p>
        <h2 className="h-section text-[24px] md:text-[28px]">{title}</h2>
        {sub && <p className="mt-1 max-w-2xl text-[14.5px] text-secondary">{sub}</p>}
      </div>
      <Badge tone="info" title="Where this finding came from">
        {label}
      </Badge>
    </Reveal>
  );
}

function ScoreSection({ readiness }: { readiness: Readiness }) {
  return (
    <section aria-labelledby="score-title">
      <SectionHead eyebrow="Integration Readiness Score" title="How easily AI can connect to your site" sub="Measures how easily AI features can connect through APIs, webhooks or embeddable components, without rewriting core systems." label="Automated check · fixed rules" />
      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <Reveal className="panel-warm flex flex-col items-center justify-center p-8 text-center">
          <ScoreRing score={readiness.score} size={190} />
          <p id="score-title" className="h-section mt-4 text-[22px]">
            {readiness.bandLabel}
          </p>
          <p className="mt-1 max-w-[260px] text-[14px] text-secondary">{readiness.bandSummary}</p>
        </Reveal>
        <Reveal r={1} className="rounded-[var(--radius-lg)] border border-line bg-surface p-6 shadow-card">
          <ul className="divide-y divide-divider">
            {readiness.components.map((c) => (
              <li key={c.key} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="font-semibold text-heading">{c.label}</p>
                  <p className="font-mono text-[13px] tabular-nums text-ink">
                    {c.points}
                    <span className="text-muted">/{c.max}</span>
                  </p>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
                  <BarFill value={Math.round((c.points / c.max) * 100)} className="h-full rounded-full bg-gradient-to-r from-gold to-[#f28c1e]" />
                </div>
                <p className="mt-2 text-[13.5px] text-secondary">{c.reasons.join(" ")}</p>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

function SignalsSection({ readiness }: { readiness: Readiness }) {
  return (
    <section aria-labelledby="signals-title">
      <SectionHead eyebrow="Detected tech & site signals" title="What we found on your site" label="Automated check" />
      <h2 id="signals-title" className="sr-only">
        Detected signals
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {readiness.signals.map((g, i) => (
          <Reveal key={g.key} r={i} className="card-lift rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-card">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-secondary">{g.label}</h3>
            <ul className="mt-3 space-y-2">
              {g.items.map((it) => (
                <li key={it.label} className={cx("flex items-start gap-2.5 text-[14.5px]", it.status === "found" ? "text-heading" : "text-muted")}>
                  <span aria-hidden className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", it.status === "found" ? "bg-success-fill" : "bg-line-strong")} />
                  <span>
                    {it.label}
                    {it.detail && <span className="text-muted"> · {it.detail}</span>}
                    {it.status === "found" && it.certainty && it.certainty !== "confirmed" && <span className="text-[12px] text-muted"> · {it.certainty === "inferred" ? "likely" : "possible"}</span>}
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
  const source = cards.some((c) => c.source === "ai") ? "AI suggestions · each checked against evidence" : "Rule-based suggestions · each checked against evidence";
  return (
    <section aria-labelledby="cards-title">
      <SectionHead eyebrow="Recommended AI upgrades" title="Practical AI features that fit what you have" sub="Quick, low-friction plug-ins first. Each one connects to your existing site — no rebuild." label={source} />
      <h2 id="cards-title" className="sr-only">
        Recommended AI upgrades
      </h2>
      {cards.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {cards.map((c, i) => (
            <Reveal as="article" key={c.id} r={i} className="card-lift flex flex-col rounded-[22px] border border-line bg-surface p-6 shadow-card">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold font-mono text-[12px] font-bold text-brand-ink">{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <h3 className="h-section text-[19px]">{c.title}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={c.effort === "small" ? "success" : "gold"}>{c.effortLabel}</Badge>
                    <Badge tone="neutral">{c.connectionLabel}</Badge>
                    {c.matchesObjective && <Badge tone="info">Matches your goal</Badge>}
                  </div>
                </div>
              </div>
              <dl className="mt-5 space-y-3.5 text-[14.5px]">
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">What it does</dt>
                  <dd className="mt-0.5 text-ink">{c.whatItDoes}</dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">How it plugs in — no rebuild</dt>
                  <dd className="mt-0.5 text-ink">{c.howItPlugsIn}</dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">Expected business value</dt>
                  <dd className="mt-0.5 text-ink">{c.businessValue}</dd>
                </div>
              </dl>
              {c.basedOn.length > 0 && (
                <div className="mt-auto pt-5">
                  <p className="rounded-[14px] bg-surface-warm px-3.5 py-2.5 text-[12.5px] text-secondary">
                    <strong className="text-heading">Based on what we found:</strong> {c.basedOn.map((b) => `“${b.text}”`).join(" · ")}
                  </p>
                </div>
              )}
            </Reveal>
          ))}
        </div>
      ) : (
        <Reveal className="panel-warm p-6 text-[15px] text-secondary">
          No AI upgrade met our evidence bar for this site yet. That is a valid result — we only recommend what the evidence supports. The Encircle team can look deeper with you in a walkthrough.
        </Reveal>
      )}
    </section>
  );
}
