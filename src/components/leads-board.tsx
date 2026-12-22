"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRightIcon, ChevronIcon, MailIcon, SearchIcon } from "./icons";
import { ScoreRing } from "./score-ring";
import { Badge, StatusBadge } from "./ui";

export type BoardScan = { id: string; score: number | null; status: string; visitor: boolean; pages: number; ideas: number; date: string; when: string };
export type BoardLead = { name: string; email: string; emailStatus: "sent" | "failed" | "skipped" | "pending"; walkthrough: boolean };
/** One website with all its scans (newest first) and everyone who left their details. */
export type BoardSite = { host: string; scans: BoardScan[]; leads: BoardLead[] };

const EMAIL = {
  sent: { tone: "success", label: "Report emailed" },
  failed: { tone: "error", label: "Email failed" },
  skipped: { tone: "neutral", label: "Email is switched off" },
  pending: { tone: "neutral", label: "Sending email…" },
} as const;

const FILTERS: { key: string; label: string; test: (s: BoardSite) => boolean }[] = [
  { key: "all", label: "All websites", test: () => true },
  { key: "leads", label: "Left their details", test: (s) => s.leads.length > 0 },
  { key: "walkthrough", label: "Asked for a walkthrough", test: (s) => s.leads.some((l) => l.walkthrough) },
  { key: "team", label: "Scanned by the team", test: (s) => s.scans.some((x) => !x.visitor) },
];

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function LeadsBoard({ sites }: { sites: BoardSite[] }) {
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const test = FILTERS.find((f) => f.key === filter)!.test;
  const shown = sites.filter((s) => test(s) && (!needle || `${s.host} ${s.leads.map((l) => `${l.name} ${l.email}`).join(" ")}`.toLowerCase().includes(needle)));

  return (
    <section aria-label="Scanned websites">
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const on = f.key === filter;
            return (
              <button key={f.key} type="button" aria-pressed={on} onClick={() => setFilter(f.key)} className={`rounded-full border px-4 py-2 text-[14px] font-semibold soft-hover ${on ? "border-gold bg-gold text-brand-ink" : "border-line bg-surface text-heading hover:bg-gold-wash"}`}>
                {f.label} <span className="ml-1 tabular-nums opacity-70">{sites.filter(f.test).length}</span>
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-2.5 focus-within:border-gold lg:w-72">
          <SearchIcon className="shrink-0 text-gold-hover" />
          <span className="sr-only">Search websites and people</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a website or person" className="w-full bg-transparent text-[14.5px] text-ink outline-none placeholder:text-muted" />
        </label>
      </div>
      <p className="sr-only" role="status">
        {plural(shown.length, "website")} shown
      </p>
      {shown.length === 0 && <p className="ec-card px-5 py-10 text-center text-secondary">No website matches. Choose “All websites” or try another word.</p>}
      <ul className="space-y-3">
        {shown.map((s, i) => (
          <Site key={s.host} s={s} r={Math.min(i, 8)} />
        ))}
      </ul>
    </section>
  );
}

function Site({ s, r }: { s: BoardSite; r: number }) {
  const latest = s.scans[0];
  return (
    <li className="ec-card card-lift pop-in" style={{ "--r": r } as React.CSSProperties}>
      <div className="grid items-center gap-x-6 gap-y-4 p-5 md:grid-cols-[64px_minmax(0,1.25fr)_minmax(0,1fr)_auto]">
        <div className="flex items-center gap-4 md:block">
          {latest.score != null ? (
            <ScoreRing score={latest.score} size={64} compact />
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-full border-2 border-dashed border-line text-center text-[11.5px] font-semibold leading-tight text-secondary">
              No
              <br />
              score
            </div>
          )}
        </div>
        <div className="min-w-0">
          <Link href={`/admin/scans/${latest.id}`} className="block break-words text-[17px] font-bold leading-snug text-heading underline-offset-4 hover:underline">
            {s.host}
          </Link>
          <p className="mt-1 text-[14px] text-secondary">
            {plural(latest.pages, "page")} read · {plural(latest.ideas, "AI idea")} · <span title={latest.date}>{latest.when}</span>
          </p>
          {latest.status !== "completed" && (
            <div className="mt-2">
              <StatusBadge status={latest.status} />
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-3">
          {s.leads.length ? (
            s.leads.map((l) => (
              <div key={l.email} className="flex items-start gap-3">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-[14px] font-bold text-brand-ink">
                  {l.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold leading-tight text-heading">{l.name}</p>
                  <a href={`mailto:${l.email}`} className="mt-0.5 flex items-center gap-1.5 text-[13.5px] text-secondary underline-offset-4 hover:text-heading hover:underline">
                    <MailIcon size={14} className="shrink-0 text-gold-hover" />
                    <span className="truncate">{l.email}</span>
                  </a>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {l.walkthrough && <Badge tone="success">Wants a walkthrough</Badge>}
                    <Badge tone={EMAIL[l.emailStatus].tone}>{EMAIL[l.emailStatus].label}</Badge>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <p className="text-[14px] text-secondary">{latest.visitor ? "Visitor left no contact details" : "Scanned by the Encircle team"}</p>
          )}
        </div>
        <Link href={`/admin/scans/${latest.id}`} aria-label={`Open the scan of ${s.host}`} className="ec-open inline-flex items-center justify-center gap-2 rounded-full border border-gold bg-gold-wash px-5 py-2.5 text-[14.5px] font-semibold text-heading">
          Open
          <ArrowRightIcon size={16} className="ec-arrow" />
        </Link>
      </div>
      <details className="fold border-t border-[#f1dfb5]">
        <summary className="flex items-center gap-2 rounded-b-[20px] px-5 py-3 text-[14px] font-semibold text-heading">
          <ChevronIcon size={16} className="chev text-gold-hover" />
          {s.scans.length > 1 ? `All ${s.scans.length} scans of this website` : "Scan details"}
        </summary>
        <ul className="divide-y divide-divider px-5 pb-3">
          {s.scans.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-5 gap-y-1.5 py-2.5 text-[14px] text-secondary">
              <span className="w-40 font-semibold text-heading">{x.date}</span>
              <span>{x.visitor ? "Visitor" : "Team"}</span>
              <span>{x.score != null ? `Score ${x.score}` : "No score"}</span>
              <span>{plural(x.ideas, "idea")}</span>
              <StatusBadge status={x.status} />
              <span className="flex gap-4 md:ml-auto">
                <Link href={`/admin/scans/${x.id}`} className="font-semibold text-heading underline decoration-gold underline-offset-4">
                  Team view
                </Link>
                <Link href={`/scan/${x.id}`} className="font-semibold text-heading underline decoration-gold underline-offset-4">
                  What the visitor saw
                </Link>
              </span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}
