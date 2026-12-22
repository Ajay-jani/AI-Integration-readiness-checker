"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { SourceGroup } from "@/lib/report/brief";
import { CloseIcon, SearchIcon } from "../icons";

/** Opens the side panel with the sources behind a statement, so nobody loses their place in the report. */
const Ctx = createContext<{ show: (refs: string[]) => void; find: (refs: string[]) => SourceGroup[] }>({ show: () => {}, find: () => [] });

export function SourcesProvider({ groups, children }: { groups: SourceGroup[]; children: React.ReactNode }) {
  const [open, setOpen] = useState<SourceGroup[] | null>(null);
  const byRef = useMemo(() => new Map(groups.flatMap((g) => g.refs.map((r) => [r, g] as const))), [groups]);
  const find = useCallback((refs: string[]) => [...new Set(refs.map((r) => byRef.get(r)).filter((g): g is SourceGroup => Boolean(g)))], [byRef]);
  const show = useCallback((refs: string[]) => setOpen(find(refs)), [find]);
  const value = useMemo(() => ({ show, find }), [show, find]);
  // Older links point at one source (/report#E12): open it in the panel
  useEffect(() => {
    const ref = window.location.hash.match(/^#(E\d+)$/)?.[1];
    if (!ref) return;
    const t = setTimeout(() => show([ref]));
    return () => clearTimeout(t);
  }, [show]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {open && <Panel groups={open} onClose={() => setOpen(null)} />}
    </Ctx.Provider>
  );
}

function Panel({ groups, onClose }: { groups: SourceGroup[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    // A click on the dimmed area lands on the dialog itself, not on its content
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === e.currentTarget && ref.current?.close()} aria-labelledby="src-title" data-lenis-prevent className="side-panel no-print">
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-surface px-5 py-3.5">
          <h2 id="src-title" className="text-lead font-bold text-heading">Where this comes from</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="t-icon-btn">
            <CloseIcon />
          </button>
        </header>
        <ul className="divide-y divide-divider px-5">
          {groups.map((g) => (
            <li key={g.id} className="py-5">
              <p className="flex items-center justify-between gap-3 text-caption text-secondary">
                <span className="font-semibold text-heading">{g.type}</span>
                <span className="tabular-nums">{g.refs.length > 1 ? `${g.refs[0]} and ${g.refs.length - 1} more` : g.refs[0]}</span>
              </p>
              <Quote g={g} />
              <Pages g={g} />
              {g.uses.length > 0 && <p className="mt-3 text-small text-secondary"><span className="font-semibold text-heading">Backs up:</span> {g.uses.join(", ")}</p>}
            </li>
          ))}
          {groups.length === 0 && <li className="py-8 text-body text-secondary">This source is no longer saved.</li>}
        </ul>
      </div>
    </dialog>
  );
}

/** Rendered as text (React escapes it): untrusted site content can never inject markup. */
function Quote({ g }: { g: SourceGroup }) {
  return <p className={`mt-2 whitespace-pre-wrap break-words rounded-[var(--radius-sm)] bg-surface-sunken px-3.5 py-3 text-ink ${g.type === "Text" ? "text-small" : "font-mono text-caption"}`}>{g.text}</p>;
}

const SHOWN = 5;
function Pages({ g }: { g: SourceGroup }) {
  const [all, setAll] = useState(false);
  const list = all ? g.pages : g.pages.slice(0, SHOWN);
  return (
    <div className="mt-3 text-small text-secondary">
      <span className="font-semibold text-heading">{g.pages.length > 1 ? `Seen on ${g.pages.length} pages:` : "Seen on:"}</span>{" "}
      {list.map((p, i) => (
        <span key={`${p.name}${p.url}`}>
          {i > 0 && ", "}
          {p.url ? (
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-4 hover:text-heading hover:decoration-gold">{p.name}</a>
          ) : (
            p.name
          )}
        </span>
      ))}
      {g.pages.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="ml-1.5 font-semibold text-heading underline decoration-gold underline-offset-4">
          {all ? "Show fewer" : `and ${g.pages.length - SHOWN} more`}
        </button>
      )}
    </div>
  );
}

/** "2 sources": counts different sources, not the 25 pages that repeat the same one. */
export function SourceButton({ refs, weak }: { refs: string[]; weak?: boolean }) {
  const { show, find } = useContext(Ctx);
  const n = find(refs ?? []).length;
  if (!n) return <span className="text-caption text-muted">No source saved</span>;
  return (
    <button type="button" onClick={() => show(refs)} title={weak ? "The source only partly supports this. Check it before you rely on it." : undefined} className={`t-source ${weak ? "is-weak" : ""}`}>
      {weak ? "Double-check" : n === 1 ? "1 source" : `${n} sources`}
    </button>
  );
}

const PER_PAGE = 12;

export function ProofTable({ groups, total }: { groups: SourceGroup[]; total: number }) {
  const { show } = useContext(Ctx);
  const used = useMemo(() => groups.filter((g) => g.uses.length), [groups]);
  const [scope, setScope] = useState<"used" | "all">(used.length ? "used" : "all");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);

  const base = scope === "used" ? used : groups;
  const kinds = [...new Set(base.map((g) => g.group))];
  const needle = q.trim().toLowerCase();
  const found = base.filter((g) => (!kind || g.group === kind) && (!needle || `${g.refs.join(" ")} ${g.type} ${g.text} ${g.uses.join(" ")} ${g.pages.map((p) => p.name).join(" ")}`.toLowerCase().includes(needle)));
  const last = Math.max(0, Math.ceil(found.length / PER_PAGE) - 1);
  const at = Math.min(page, last);
  const rows = found.slice(at * PER_PAGE, (at + 1) * PER_PAGE);
  const reset = (fn: () => void) => () => {
    fn();
    setPage(0);
  };

  return (
    <div>
      <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line p-4">
        <div role="group" aria-label="Which sources" className="t-switch">
          <button type="button" aria-pressed={scope === "used"} disabled={!used.length} onClick={reset(() => { setScope("used"); setKind(""); })}>Used in this report <span>{used.length}</span></button>
          <button type="button" aria-pressed={scope === "all"} onClick={reset(() => { setScope("all"); setKind(""); })}>Everything saved <span>{groups.length}</span></button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {kinds.length > 1 && kinds.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={reset(() => setKind(kind === k ? "" : k))} className="t-chip">{k}</button>
          ))}
        </div>
        <label className="t-search sm:ml-auto sm:w-60">
          <SearchIcon size={16} />
          <span className="sr-only">Search the sources</span>
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search" />
        </label>
      </div>
      <p className="sr-only" role="status">{found.length} sources found</p>

      <div className="no-print">
        {found.length === 0 && <p className="px-4 py-10 text-center text-body text-secondary">Nothing matches. Try another word.</p>}
        {found.length > 0 && (
          <div className="t-proof t-proof-head" aria-hidden>
            <span>What we saw</span><span>Type</span><span>Where</span><span>Backs up</span>
          </div>
        )}
        <ul>
          {rows.map((g) => (
            <li key={g.id}>
              <button type="button" onClick={() => show(g.refs)} className="t-proof t-proof-row">
                <span className={`line-clamp-2 break-words text-ink ${g.type === "Text" ? "text-small" : "font-mono text-caption"}`}>{g.text}</span>
                <span>{g.type}</span>
                <span className="truncate">{g.pages.length > 1 ? `${g.pages.length} pages` : g.pages[0]?.name}</span>
                <span className="line-clamp-2">{g.uses.length ? `${g.uses[0]}${g.uses.length > 1 ? ` +${g.uses.length - 1}` : ""}` : "Not used"}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-small text-secondary">
          <span>{total > groups.length && `We saved ${total} sources and merged the repeats into ${groups.length}.`}</span>
          {last > 0 && (
            <span className="flex items-center gap-2">
              <button type="button" disabled={at === 0} onClick={() => setPage(at - 1)} className="t-btn">Previous</button>
              <span className="tabular-nums">{at + 1} of {last + 1}</span>
              <button type="button" disabled={at === last} onClick={() => setPage(at + 1)} className="t-btn">Next</button>
            </span>
          )}
        </div>
      </div>

      {/* The PDF lists what the report relies on, not every saved source */}
      <ul className="hidden space-y-3 print:block">
        {used.map((g) => (
          <li key={g.id} className="avoid-break text-small">
            <strong>{g.refs[0]} · {g.type}</strong> ({g.pages.length > 1 ? `${g.pages.length} pages` : g.pages[0]?.name}): {g.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
