"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { ScoreChip, StatusDot } from "./bits";
import { CheckIcon, CopyIcon, DownloadIcon } from "../icons";

export type Tab = { id: string; label: string; count?: number; panel: React.ReactNode };

/** The open tab and idea live in the address (?view=ideas&idea=...), so a colleague can be sent straight to them. */
function go(view: string, idea?: string) {
  const p = new URLSearchParams({ view });
  if (idea) p.set("idea", idea);
  window.history.pushState(null, "", `?${p}`);
}
const toTop = () => {
  const el = document.getElementById("workspace");
  if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView();
};

/** All tabs are in the page and only one is shown; the browser's "Save as PDF" prints every one of them. */
export function Workspace({ tabs }: { tabs: Tab[] }) {
  const asked = useSearchParams().get("view");
  const open = tabs.find((t) => t.id === asked)?.id ?? tabs[0].id;
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === open);
    const to = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(tabs[to].id);
    list.current?.querySelectorAll<HTMLElement>("[role=tab]")[to]?.focus();
  };
  return (
    <div id="workspace" className="scroll-mt-14">
      <div ref={list} role="tablist" aria-label="Parts of this scan" onKeyDown={onKeyDown} className="t-tabs no-print">
        {tabs.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={t.id === open} aria-controls={`panel-${t.id}`} tabIndex={t.id === open ? 0 : -1} onClick={() => { go(t.id); toTop(); }}>
            {t.label}
            {t.count !== undefined && <span>{t.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} tabIndex={-1} className={`pt-5 outline-none ${t.id === open ? "" : "hidden print:block"}`}>
          <h2 className="mb-3 hidden text-card font-bold text-heading print:block">{t.label}</h2>
          {t.panel}
        </div>
      ))}
    </div>
  );
}

/** Link to a tab (and idea) of the same scan, without loading the page again. */
export function GoTo({ view, idea, className, children }: { view: string; idea?: string; className?: string; children: React.ReactNode }) {
  return (
    <a
      href={`?view=${view}${idea ? `&idea=${idea}` : ""}`}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return; // still opens in a new tab
        e.preventDefault();
        go(view, idea);
        toTop();
      }}
    >
      {children}
    </a>
  );
}

export type IdeaTab = { id: string; title: string; feasibility: string | null; score: number | null; sheet: React.ReactNode };

/** Ideas on the left, the build sheet of the chosen one on the right. */
export function IdeaPicker({ ideas, children }: { ideas: IdeaTab[]; children?: React.ReactNode }) {
  const asked = useSearchParams().get("idea");
  const open = ideas.find((i) => i.id === asked)?.id ?? ideas[0]?.id;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="no-print space-y-4 lg:sticky lg:top-[124px]">
        <nav aria-label="Ideas" className="t-card overflow-hidden">
          <ul className="divide-y divide-divider">
            {ideas.map((i) => (
              <li key={i.id}>
                <GoTo view="ideas" idea={i.id} className={`t-idea ${i.id === open ? "is-open" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-small font-semibold leading-snug text-heading">{i.title}</span>
                    <span className="mt-1 block"><StatusDot feasibility={i.feasibility} /></span>
                  </span>
                  <ScoreChip score={i.score} />
                </GoTo>
              </li>
            ))}
          </ul>
        </nav>
        {children}
      </div>
      <div className="min-w-0">
        {ideas.map((i) => (
          <div key={i.id} className={i.id === open ? "" : "hidden print:mt-6 print:block"}>
            {i.sheet}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CopyButton({ text, children }: { text: string; children: React.ReactNode }) {
  const [state, setState] = useState<"" | "ok" | "no">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
    } catch {
      setState("no");
    }
    setTimeout(() => setState(""), 2500);
  };
  return (
    <button type="button" onClick={copy} className="t-btn no-print">
      {state === "ok" ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
      <span aria-live="polite">{state === "ok" ? "Copied" : state === "no" ? "Your browser blocked copying" : children}</span>
    </button>
  );
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="t-btn">
      <DownloadIcon size={16} />
      Save as PDF
    </button>
  );
}
