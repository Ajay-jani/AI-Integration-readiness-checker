"use client";

import Link from "next/link";
import { useState } from "react";
import { BulkBar, PickBox, useBulk, type Bulk, type PickableScan } from "./bulk-scans";
import { ChevronIcon, SearchIcon, TrashIcon } from "./icons";
import { ScoreChip } from "./scan/bits";
import { Badge, StatusBadge } from "./ui";

export type BoardScan = PickableScan & { score: number | null; visitor: boolean; pages: number; ideas: number; date: string; when: string };
export type BoardLead = { name: string; email: string; emailStatus: "sent" | "failed" | "skipped" | "pending"; walkthrough: boolean };
/** One website with all its scans (newest first) and everyone who left their details. */
export type BoardSite = { host: string; scans: BoardScan[]; leads: BoardLead[] };

const FILTERS: { key: string; label: string; test: (s: BoardSite) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "leads", label: "Left details", test: (s) => s.leads.length > 0 },
  { key: "walkthrough", label: "Want a walkthrough", test: (s) => s.leads.some((l) => l.walkthrough) },
  { key: "team", label: "Our own scans", test: (s) => s.scans.some((x) => !x.visitor) },
];

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function LeadsBoard({ sites, trashCount }: { sites: BoardSite[]; trashCount: number }) {
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const test = FILTERS.find((f) => f.key === filter)!.test;
  const shown = sites.filter((s) => test(s) && (!needle || `${s.host} ${s.leads.map((l) => `${l.name} ${l.email}`).join(" ")}`.toLowerCase().includes(needle)));

  const scans = shown.flatMap((s) => s.scans);
  const bulk = useBulk(scans);
  const trashLink = trashCount > 0 && (
    <Link href="/admin/trash" className="inline-flex items-center gap-1.5 text-small font-semibold text-secondary hover:text-heading">
      <TrashIcon size={16} />
      Trash <span className="tabular-nums">{trashCount}</span>
    </Link>
  );
  // Same position in the tree in both cases, so the message with "Undo" survives when the list becomes empty.
  if (!sites.length) {
    return (
      <section aria-label="Scanned websites" className="mt-4 flex justify-center">
        {trashLink}
        <BulkBar bulk={bulk} mode="list" />
      </section>
    );
  }

  return (
    <section aria-label="Scanned websites" className="pb-24">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" aria-pressed={f.key === filter} onClick={() => setFilter(f.key)} className="t-chip">
            {f.label} <span>{sites.filter(f.test).length}</span>
          </button>
        ))}
        <label className="t-search sm:ml-auto sm:w-64">
          <SearchIcon size={16} className="shrink-0" />
          <span className="sr-only">Search websites and people</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a website or person" />
        </label>
      </div>
      <p className="sr-only" role="status">
        {plural(shown.length, "website")} shown
      </p>
      <div className="t-card overflow-hidden">
        <div className="flex min-h-11 items-center justify-between gap-4 border-b border-line px-5">
          {shown.length > 0 ? (
            <PickBox bulk={bulk} scans={scans}>
              Select all
            </PickBox>
          ) : (
            <span />
          )}
          {trashLink}
        </div>
        {shown.length === 0 && <p className="px-5 py-10 text-center text-body text-secondary">No website matches. Try another word or filter.</p>}
        <ul className="divide-y divide-divider">
          {shown.map((s) => (
            <Site key={s.host} s={s} bulk={bulk} />
          ))}
        </ul>
      </div>
      <BulkBar bulk={bulk} mode="list" />
    </section>
  );
}

/** One line per website, so twenty of them fit on a screen. Older scans of the same site fold out below it. */
function Site({ s, bulk }: { s: BoardSite; bulk: Bulk }) {
  const latest = s.scans[0];
  const href = `/admin/scans/${latest.id}`;
  return (
    <li data-site={s.host} className={s.scans.some((x) => bulk.isPicked(x.id)) ? "is-picked" : undefined}>
      <div className="t-site">
        <PickBox bulk={bulk} scans={s.scans} label={`Select ${s.host} (${plural(s.scans.length, "scan")})`} />
        <ScoreChip score={latest.score} />
        <div className="min-w-0">
          <Link href={href} className="break-words text-body font-semibold text-heading underline-offset-4 hover:underline">
            {s.host}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-small text-secondary">
            {latest.status === "completed" ? plural(latest.ideas, "idea") : <StatusBadge status={latest.status} />}
            <span className="min-[900px]:hidden" title={latest.date}>{latest.when}</span>
          </p>
        </div>
        <div className="t-site-person space-y-1.5">
          {s.leads.length ? (
            s.leads.map((l) => (
              <div key={l.email} className="min-w-0 text-small">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-heading">
                  {l.name}
                  {l.walkthrough && <Badge tone="success">Wants a walkthrough</Badge>}
                  {l.emailStatus === "failed" && <Badge tone="error">Report email failed</Badge>}
                </p>
                <a href={`mailto:${l.email}`} className="block truncate text-secondary underline-offset-4 hover:text-heading hover:underline">{l.email}</a>
              </div>
            ))
          ) : (
            <p className="text-small text-secondary">{latest.visitor ? "No contact details" : "Scanned by the team"}</p>
          )}
        </div>
        <span className="hidden text-small text-secondary min-[900px]:block" title={latest.date}>{latest.when}</span>
        <Link href={href} aria-label={`Open the scan of ${s.host}`} className="t-btn col-start-4 row-start-1 min-[900px]:col-auto min-[900px]:row-auto">
          Open
        </Link>
      </div>
      {s.scans.length > 1 && (
        <details className="fold">
          <summary className="flex items-center gap-1.5 px-5 pb-2.5 pl-[56px] text-caption font-semibold text-secondary hover:text-heading">
            <ChevronIcon size={14} className="chev" />
            {plural(s.scans.length - 1, "earlier scan")}
          </summary>
          <ul className="border-t border-divider bg-surface-warm py-1">
            {s.scans.slice(1).map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-2 text-small text-secondary">
                <PickBox bulk={bulk} scans={[x]} label={`Select the scan of ${s.host} from ${x.date}`} />
                <Link href={`/admin/scans/${x.id}`} className="w-40 font-semibold text-heading underline decoration-gold underline-offset-4">{x.date}</Link>
                <span>{x.visitor ? "Visitor" : "Team"}</span>
                <span>{x.score != null ? `Score ${x.score}` : "No score"}</span>
                {x.status === "completed" ? <span>{plural(x.ideas, "idea")}</span> : <StatusBadge status={x.status} />}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
