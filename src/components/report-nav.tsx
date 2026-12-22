"use client";

import { useEffect, useRef, useState } from "react";
import { BuildingIcon, CheckIcon, CogIcon, GlobeIcon, ListIcon, SearchIcon, SparkIcon } from "./icons";

export type Chapter = { title: string; icon: keyof typeof ICONS; items: { id: string; label: string }[] };
const ICONS = { start: BuildingIcon, site: GlobeIcon, ideas: SparkIcon, build: CogIcon, proof: SearchIcon } as const;

/** A section counts as "being read" once its heading passes this many pixels from the top (below the header). */
const READ_LINE = 190;

/**
 * Report contents as a reading journey: five chapters joined by a gold line that fills while you scroll. The chapter
 * you are in opens by itself, finished ones get a tick, and the ring shows how much of the report you have read.
 */
export function ReportNav({ chapters }: { chapters: Chapter[] }) {
  const ids = chapters.flatMap((c) => c.items.map((i) => i.id));
  const key = ids.join(",");
  const [active, setActive] = useState(0);
  const [read, setRead] = useState(0);
  const [within, setWithin] = useState(0); // how far through the current section, 0-1
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = key.split(",");
    let raf = 0;
    const update = () => {
      raf = 0;
      const tops = list.map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const atEnd = max > 0 && window.scrollY >= max - 4;
      let i = 0;
      tops.forEach((t, n) => {
        if (t <= READ_LINE) i = n;
      });
      if (atEnd) i = list.length - 1; // the last section may be too short to reach the line
      const next = tops[i + 1];
      setActive(i);
      const part = atEnd ? 1 : Number.isFinite(next) && next > tops[i] ? Math.min(1, Math.max(0, (READ_LINE - tops[i]) / (next - tops[i]))) : 0;
      setWithin(part);
      // Counted in sections, not page height: the long list of sources would otherwise be most of the report.
      setRead(Math.round(((i + part) / list.length) * 100));
    };
    const on = () => (raf ||= requestAnimationFrame(update));
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, [key]);

  // Phone sheet: close on Escape or a tap outside
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const out = (e: PointerEvent) => !sheet.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", esc);
    document.addEventListener("pointerdown", out);
    return () => {
      document.removeEventListener("keydown", esc);
      document.removeEventListener("pointerdown", out);
    };
  }, [open]);

  const starts = chapters.map((_, n) => chapters.slice(0, n).reduce((s, c) => s + c.items.length, 0));
  const current = chapters.flatMap((c) => c.items)[active];

  const journey = (
    <ol className="journey space-y-3">
      {chapters.map((c, n) => {
        const start = starts[n];
        const end = start + c.items.length;
        const now = active >= start && active < end;
        const done = active >= end;
        const p = done ? 1 : now ? (active - start + within) / c.items.length : 0;
        const Icon = done ? CheckIcon : ICONS[c.icon];
        return (
          <li key={c.title} className={`journey-chapter ${now ? "is-now" : done ? "is-read" : ""}`}>
            {n < chapters.length - 1 && <span aria-hidden className="journey-rail" style={{ "--p": p } as React.CSSProperties} />}
            <span aria-hidden className="journey-tile">
              <Icon size={18} />
            </span>
            <a href={`#${c.items[0].id}`} onClick={() => setOpen(false)} className="block min-h-[40px] py-1">
              <span className="block text-body font-bold leading-tight text-heading">{c.title}</span>
              <span className="text-caption text-secondary">{done ? "Done" : now ? `Part ${active - start + 1} of ${c.items.length}` : `${c.items.length} parts`}</span>
            </a>
            <div className="journey-parts">
              <ol>
                {c.items.map((it, k) => (
                  <li key={it.id}>
                    <a href={`#${it.id}`} onClick={() => setOpen(false)} aria-current={active === start + k ? "location" : undefined} className="journey-part">
                      {it.label}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </li>
        );
      })}
    </ol>
  );

  return (
    <>
      <nav aria-label="Report contents" className="no-print hidden lg:block">
        <div className="sticky top-[104px] max-h-[calc(100vh-124px)] overflow-y-auto rounded-[var(--radius-lg)] border border-line-gold bg-gradient-to-b from-surface-warm to-white p-5 shadow-card" data-lenis-prevent>
          <div className="mb-5 flex items-center gap-3.5 border-b border-divider pb-4">
            <ReadRing value={read} />
            <div className="min-w-0">
              <p className="text-caption text-secondary">You are reading</p>
              <p key={current?.id} className="pop-in text-body font-bold leading-snug text-heading">
                {current?.label}
              </p>
            </div>
          </div>
          {journey}
        </div>
      </nav>

      {/* Phones and tablets: a floating button that opens the same journey */}
      <div ref={sheet} className="no-print fixed inset-x-4 bottom-4 z-30 lg:hidden">
        {open && (
          <nav aria-label="Report contents" className="pop-in mb-2 max-h-[65vh] overflow-y-auto rounded-[var(--radius-lg)] border border-line-gold bg-white p-5 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.45)]" data-lenis-prevent>
            {journey}
          </nav>
        )}
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 rounded-full bg-brand-ink py-2 pl-2 pr-5 text-left text-white shadow-[0_14px_34px_-14px_rgba(0,0,0,0.6)]">
          <span className="rounded-full bg-white">
            <ReadRing value={read} />
          </span>
          <span className="min-w-0 flex-1 truncate text-body font-semibold">{current?.label}</span>
          <ListIcon />
          <span className="sr-only">Report contents</span>
        </button>
      </div>
    </>
  );
}

function ReadRing({ value }: { value: number }) {
  const c = 2 * Math.PI * 20;
  return (
    <span className="relative grid h-[48px] w-[48px] shrink-0 place-items-center" role="img" aria-label={`${value}% of the report read`}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="24" cy="24" r="20" fill="none" stroke="var(--divider)" strokeWidth="4" />
        <circle cx="24" cy="24" r="20" fill="none" stroke="var(--brand-gold)" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} opacity={value ? 1 : 0} />
      </svg>
      <span aria-hidden className="text-caption font-bold tabular-nums text-heading">
        {value}%
      </span>
    </span>
  );
}
