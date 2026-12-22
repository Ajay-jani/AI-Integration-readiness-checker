"use client";

import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { SearchIcon } from "./icons";

/** One piece of evidence, already worded for reading (built on the server; confidential text never gets here). */
export type EvidenceRow = { ref: string; group: string; type: string; where: string; url: string | null; text: string; confidential: boolean };

/** Shown before "Show all": a full scan can have hundreds of sources. */
const FIRST = 12;

/** Every fact in the report links to one of these cards (#E12). Filter by type or search the text. */
export function EvidenceExplorer({ rows }: { rows: EvidenceRow[] }) {
  const [group, setGroup] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.group, (m.get(r.group) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  // A "3 sources" link must always find its card, so following one clears the filters before the page scrolls.
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href*="#E"]');
      if (a && /#E\d+$/.test(a.getAttribute("href") ?? "")) {
        flushSync(() => {
          setGroup(null);
          setQ("");
          setAll(true);
        });
      }
    };
    // Arriving from another page with #E40 in the address: open the full list, then go to that card.
    if (/^#E\d+$/.test(window.location.hash)) {
      const id = window.location.hash.slice(1);
      requestAnimationFrame(() => {
        flushSync(() => setAll(true));
        document.getElementById(id)?.scrollIntoView();
      });
    }
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => (!group || r.group === group) && (!needle || `${r.ref} ${r.type} ${r.where} ${r.text}`.toLowerCase().includes(needle)));

  const chip = (label: string, count: number, on: boolean, pick: () => void) => (
    <button key={label} type="button" aria-pressed={on} onClick={pick} className={`rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold soft-hover ${on ? "border-gold bg-gold text-brand-ink" : "border-line bg-surface text-heading hover:bg-gold-wash"}`}>
      {label} <span className="ml-1 tabular-nums opacity-70">{count}</span>
    </button>
  );

  return (
    <div>
      <div className="no-print mb-4 space-y-3">
        <label className="flex items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-2.5 focus-within:border-gold">
          <SearchIcon className="shrink-0 text-gold-hover" />
          <span className="sr-only">Search the sources</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the sources, for example: booking" className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-muted" />
        </label>
        <div className="flex flex-wrap gap-2">
          {chip("All", rows.length, !group, () => setGroup(null))}
          {groups.map(([g, n]) => chip(g, n, group === g, () => setGroup(group === g ? null : g)))}
        </div>
      </div>
      <p className="sr-only" role="status">
        {shown.length} of {rows.length} sources shown
      </p>
      {shown.length === 0 && <p className="rounded-[14px] bg-surface-warm px-4 py-6 text-center text-secondary">Nothing matches. Try another word, or choose “All”.</p>}
      <ul className="space-y-2.5">
        {/* The rest stay in the page (hidden), so they are still printed and can be linked to. */}
        {shown.map((r, i) => (
          <Item key={r.ref} r={r} hidden={!all && i >= FIRST} />
        ))}
      </ul>
      {!all && shown.length > FIRST && (
        <button type="button" onClick={() => setAll(true)} className="no-print mt-4 w-full rounded-full border border-gold bg-gold-wash px-5 py-3 text-[15px] font-semibold text-heading transition-colors hover:bg-gold">
          Show all {shown.length} sources
        </button>
      )}
    </div>
  );
}

function Item({ r, hidden }: { r: EvidenceRow; hidden: boolean }) {
  const [open, setOpen] = useState(false);
  const long = r.text.length > 200;
  return (
    <li id={r.ref} className={`avoid-break scroll-mt-32 rounded-[14px] border border-line bg-surface px-4 py-3.5 transition-colors target:border-gold target:bg-gold-wash ${hidden ? "hidden print:block" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="rounded-md bg-gold-soft px-1.5 py-0.5 text-[12px] font-bold tabular-nums text-brand-ink">{r.ref}</span>
        <span className="text-[14.5px] font-semibold text-heading">{r.type}</span>
        {r.url ? (
          <a href={r.url} target="_blank" rel="noopener noreferrer" title={r.url} className="ml-auto text-[13.5px] text-secondary underline decoration-gold underline-offset-4 hover:text-heading">
            {r.where} ↗
          </a>
        ) : (
          <span className="ml-auto text-[13.5px] text-secondary">{r.where}</span>
        )}
      </div>
      {/* Rendered as text (React escapes it): untrusted site content can never inject markup. */}
      <p className={`ev-text mt-2 break-words text-[14.5px] leading-relaxed text-ink ${long && !open ? "line-clamp-2" : ""}`}>{r.text}</p>
      {long && (
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="no-print mt-1 text-[13.5px] font-semibold text-heading underline decoration-gold underline-offset-4">
          {open ? "Show less" : "Show all"}
        </button>
      )}
    </li>
  );
}
