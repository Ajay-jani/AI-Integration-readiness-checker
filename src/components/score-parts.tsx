"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { BoltIcon, ChevronIcon, CogIcon, SparkIcon } from "./icons";
import { BarFill } from "./motion";

export type ScorePart = { key: string; label: string; word: string; points: number; max: number; pct: number; bar: string; ink: string; sentence: string; detail: string };

/** From this share of its points a part counts as "working" (the same line as "Partly there" in plain.ts). */
const WORKING_FROM = 50;

const ORDERS = [
  { key: "strong", label: "Strengths first", icon: SparkIcon },
  { key: "fix", label: "Needs work first", icon: BoltIcon },
] as const;

/**
 * The five parts of the score, in two groups: what already works and what to improve. `parts` arrive strongest first;
 * the switch turns the whole list round, and every row glides to its new place (FLIP: measure, reorder, animate back).
 */
export function ScoreParts({ parts }: { parts: ScorePart[] }) {
  const [order, setOrder] = useState<(typeof ORDERS)[number]["key"]>("strong");
  const list = useRef<HTMLUListElement>(null);
  const before = useRef<Map<string, number> | null>(null);

  const good = parts.filter((p) => p.pct >= WORKING_FROM);
  const improve = parts.filter((p) => p.pct < WORKING_FROM);
  const groups = [
    { key: "good", title: "Already working for you", note: "Build on these", icon: SparkIcon, parts: good },
    { key: "improve", title: "Room to improve", note: "Fixing these lifts your score", icon: CogIcon, parts: improve },
  ].filter((g) => g.parts.length);
  const shown = order === "strong" ? groups : [...groups].reverse().map((g) => ({ ...g, parts: [...g.parts].reverse() }));

  const pick = (key: typeof order) => {
    if (key === order) return;
    before.current = new Map([...(list.current?.children ?? [])].map((el) => [(el as HTMLElement).dataset.k!, (el as HTMLElement).offsetTop]));
    setOrder(key);
  };

  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || !list.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    [...list.current.children].forEach((node, i) => {
      const el = node as HTMLElement;
      const from = old.get(el.dataset.k!);
      if (from === undefined || from === el.offsetTop) return;
      // dims halfway, so rows that pass each other do not hide one another
      el.animate([{ transform: `translateY(${from - el.offsetTop}px)`, opacity: 1 }, { opacity: 0.35, offset: 0.5 }, { transform: "none", opacity: 1 }], { duration: 650, delay: i * 25, easing: "cubic-bezier(0.65, 0, 0.25, 1)", fill: "backwards" });
    });
  }, [order]);

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 px-2 sm:flex-row sm:items-center sm:justify-between md:px-3">
        <p className="text-[15px] text-secondary">
          <strong className="text-heading">{good.length}</strong> already working · <strong className="text-heading">{improve.length}</strong> to improve
        </p>
        <div role="group" aria-label="Sort the list" className="relative grid grid-cols-2 rounded-full border border-line bg-surface-warm p-1">
          {/* The gold pill slides under the chosen option */}
          <span aria-hidden className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-gold shadow-[0_8px_18px_-10px_rgba(237,168,0,0.9)] transition-transform duration-[450ms] ease-[cubic-bezier(0.65,0,0.25,1)]" style={{ transform: order === "strong" ? "none" : "translateX(100%)" }} />
          {ORDERS.map((o) => (
            <button key={o.key} type="button" aria-pressed={order === o.key} onClick={() => pick(o.key)} className={`relative flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-[13.5px] font-semibold transition-colors duration-300 sm:px-4 ${order === o.key ? "text-brand-ink" : "text-secondary hover:text-heading"}`}>
              <o.icon size={16} className="max-[400px]:hidden" />
              {o.label}
            </button>
          ))}
        </div>
      </div>
      {/* Group titles are rows of the same list, so they glide together with the parts */}
      <ul ref={list} className="relative">
        {shown.flatMap((g) => [
          <li key={g.key} data-k={g.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 pb-1 pt-4 md:px-3">
            <span aria-hidden className="ec-tile">
              <g.icon />
            </span>
            <h3 className="text-[17px] font-bold text-heading">{g.title}</h3>
            <span className="text-[14px] text-secondary">{g.note}</span>
          </li>,
          ...g.parts.map((p) => <Part key={p.key} p={p} />),
        ])}
      </ul>
    </div>
  );
}

function Part({ p }: { p: ScorePart }) {
  const left = p.max - p.points;
  return (
    <li data-k={p.key} className="part-row bg-surface px-4 py-4 md:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-[16.5px] font-semibold text-heading">{p.label}</p>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold" style={{ color: p.ink, background: `color-mix(in srgb, ${p.bar} 12%, white)` }}>
            {p.word}
          </span>
          <p className="text-[15px] font-semibold tabular-nums text-heading">
            {p.points}
            <span className="font-normal text-secondary"> of {p.max} points</span>
          </p>
        </div>
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
        <BarFill value={p.pct} className="h-full rounded-full" color={p.bar} />
      </div>
      <p className="mt-2.5 text-[15px] leading-relaxed text-ink">{p.sentence}</p>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        {p.detail ? (
          <details className="fold min-w-0 flex-1 basis-[240px]">
            <summary className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-heading">
              <ChevronIcon size={15} className="chev text-gold-hover" />
              Technical detail
            </summary>
            <p className="mt-1.5 text-[14px] leading-relaxed text-secondary">{p.detail}</p>
          </details>
        ) : (
          <span />
        )}
        <span className="whitespace-nowrap text-[13.5px] font-semibold text-secondary">{left > 0 ? `+${left} points to gain` : "Full points"}</span>
      </div>
    </li>
  );
}
