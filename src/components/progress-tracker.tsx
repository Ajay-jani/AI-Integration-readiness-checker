"use client";

import { useRouter } from "next/navigation";
import type React from "react";
import { useEffect, useRef, useState } from "react";

interface StageView {
  stage: string;
  status: string;
  message: string | null;
  startedAt?: string | null;
}
interface Progress {
  status: string;
  error: string | null;
  host: string;
  stages: StageView[];
}

const LABELS: Record<string, { title: string; detail: string }> = {
  discover: { title: "Discovering the website", detail: "Polite crawl of key pages, robots.txt and sitemap; extracting text, forms and structured data." },
  detect: { title: "Verifying technology & capabilities", detail: "Matching real signals (headers, scripts, markup) against fingerprint rules." },
  business: { title: "Understanding the business", detail: "Reading the pages for industry, offerings, customers and processes; every claim is checked against its citations." },
  opportunities: { title: "Discovering AI opportunities", detail: "Catalogue-bounded opportunities grounded in observed processes and systems." },
  score: { title: "Scoring feasibility", detail: "Transparent rubric: value, feasibility, data readiness, effort, risk, cost." },
  report: { title: "Preparing the report", detail: "Assembling findings, evidence references and the executive summary." },
};

// Plain-language labels for website visitors (no internal stage names or version strings).
const VISITOR_LABELS: Record<string, { title: string; detail: string }> = {
  discover: { title: "Reading your public pages", detail: "Key pages such as home, products, services and help." },
  detect: { title: "Checking what your site is built with", detail: "Your website platform, chat, search and forms." },
  business: { title: "Understanding what your business does", detail: "What you sell, who you serve and how people buy. This can take a minute." },
  opportunities: { title: "Finding AI ideas that fit", detail: "The longest step: often 1 to 4 minutes. Every idea is checked against your own pages." },
  score: { title: "Putting the ideas in order", detail: "Quickest wins first." },
  report: { title: "Preparing your report", detail: "Almost there." },
};

const ICON: Record<string, string> = { succeeded: "✓", failed: "!", skipped: "–", running: "", pending: "" };

/** Polls the progress endpoint and refreshes the page when the assessment finishes. */
export function ProgressTracker({ id, initial, visitor }: { id: string; initial: Progress; visitor?: boolean }) {
  const router = useRouter();
  const [p, setP] = useState<Progress>(initial);

  // The score is saved with the "detect" step: reload the page data once at that moment, so it shows during the wait
  const scoreShown = useRef(isDone(initial, "detect"));

  useEffect(() => {
    if (!["queued", "running"].includes(p.status)) return;
    let alive = true;
    const t = setInterval(async () => {
      try {
        const res = await fetch(`/api/assessments/${id}/progress`, { cache: "no-store" });
        if (!res.ok) return;
        const next = (await res.json()) as Progress;
        if (!alive) return;
        setP(next);
        if (!["queued", "running"].includes(next.status)) {
          clearInterval(t);
          router.refresh();
        } else if (visitor && !scoreShown.current && isDone(next, "detect")) {
          scoreShown.current = true;
          router.refresh();
        }
      } catch {
        /* transient network error: keep polling */
      }
    }, 2500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id, p.status, router, visitor]);

  const done = p.stages.filter((s) => s.status === "succeeded" || s.status === "skipped").length;
  const pct = p.stages.length ? Math.round((done / p.stages.length) * 100) : 0;
  return (
    <div className="relative">
      {/* Gold rail fills as stages finish (decorative; status is announced per step). */}
      <div aria-hidden className="agent-rail absolute bottom-6 left-[29px] top-6 w-[2px] rounded-full" style={{ "--p": `${pct}%` } as React.CSSProperties} />
      <ol className="relative space-y-3" aria-live="polite">
        {p.stages.map((s, i) => {
          const meta = (visitor ? VISITOR_LABELS : LABELS)[s.stage] ?? { title: s.stage, detail: "" };
          const running = s.status === "running";
          const finished = s.status === "succeeded";
          return (
            <li
              key={s.stage}
              className={`agent-step pop-in flex gap-4 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3.5 ${running ? "is-now" : ""} ${finished ? "is-done" : ""}`}
              style={{ "--r": i } as React.CSSProperties}
            >
              <span
                aria-hidden
                className={`agent-node mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-caption font-bold ${
                  finished ? "bg-success-fill text-white" : s.status === "failed" ? "bg-error-soft text-error" : s.status === "skipped" ? "bg-surface-sunken text-muted" : running ? "bg-gold text-brand-ink" : "border border-line bg-surface text-muted"
                }`}
              >
                {running ? <span className="h-2 w-2 rounded-full bg-brand-ink" /> : ICON[s.status] || String(i + 1)}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-heading">
                  {meta.title} <span className="sr-only">- {s.status}</span>
                </p>
                <p className={`text-small text-secondary ${running ? "typing" : ""}`}>{visitor ? meta.detail : (s.message ?? meta.detail)}</p>
                {running && <Elapsed key={s.stage} />}
              </div>
            </li>
          );
        })}
      </ol>
      {visitor && <SlowNote startedAt={p.stages.find((s) => s.stage === "discover")?.startedAt} />}
    </div>
  );
}

const isDone = (p: Progress, stage: string) => p.stages.some((s) => s.stage === stage && s.status === "succeeded");

const SLOW_AFTER_MS = 3 * 60_000;

/** After three minutes: say that it is slow, when it ends at the latest, and that nothing is lost. */
function SlowNote({ startedAt }: { startedAt?: string | null }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!startedAt) return;
    const t = setTimeout(() => setSlow(true), Math.max(0, new Date(startedAt).getTime() + SLOW_AFTER_MS - Date.now()));
    return () => clearTimeout(t);
  }, [startedAt]);
  return (
    <p role="status" className="mt-4 text-center text-small text-secondary">
      {slow ? "This one takes longer than most. We stop after about 5 minutes at the latest and show you everything that is ready." : ""}
    </p>
  );
}

/** A moving clock on the step in progress: a long step must never look like a frozen page. */
function Elapsed() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const from = Date.now();
    const t = setInterval(() => setSec(Math.round((Date.now() - from) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  // Hidden from screen readers: the list is a live region and would read out every second
  return sec >= 5 ? <p aria-hidden className="mt-1 text-caption tabular-nums text-secondary">Working for {sec < 60 ? `${sec} seconds` : `${Math.floor(sec / 60)} min ${sec % 60} s`}</p> : null;
}
