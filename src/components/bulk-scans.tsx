"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { bulkScansAction, type BulkOp } from "@/app/admin/(panel)/actions";
import { CheckIcon, RestoreIcon, TrashIcon } from "./icons";

export type PickableScan = { id: string; status: string; hasLead: boolean };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const running = (s: PickableScan) => s.status === "queued" || s.status === "running";

/**
 * Selecting scans and acting on them, shared by the leads list and the trash. `visible` are the scans on screen now:
 * a scan hidden by a filter or search is never acted on, even if it was ticked earlier.
 */
export function useBulk(visible: PickableScan[]) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<{ text: string; undo?: string[]; error?: boolean } | null>(null);
  const [busy, start] = useTransition();
  const can = visible.filter((s) => !running(s));
  const picked = can.filter((s) => ticked.has(s.id));

  const set = (scans: PickableScan[], on: boolean) =>
    setTicked((old) => {
      const next = new Set(old);
      for (const s of scans) if (on && !running(s)) next.add(s.id);
      else next.delete(s.id);
      return next;
    });

  const run = (op: BulkOp, ids: string[], after?: () => void) =>
    start(async () => {
      const res = await bulkScansAction(op, ids);
      after?.();
      if (!res.ok) return setNote({ text: res.error, error: true });
      const n = plural(res.done.length, "scan");
      const left = ids.length - res.done.length;
      const text = op === "trash" ? `${n} moved to the trash.` : op === "restore" ? `${n} back in your list.` : `${n} deleted forever.`;
      setNote({ text: left ? `${text} ${left} could not be changed (still running, or already done).` : text, undo: op === "trash" && res.done.length ? res.done : undefined });
      setTicked(new Set());
    });

  return { can, picked, busy, note, run, set, clear: () => setTicked(new Set()), dismiss: () => setNote(null), isPicked: (id: string) => ticked.has(id) };
}
export type Bulk = ReturnType<typeof useBulk>;

/** Checkbox for one or more scans; shows a dash when only some of them are ticked. */
export function PickBox({ bulk, scans, label, children }: { bulk: Bulk; scans: PickableScan[]; label?: string; children?: React.ReactNode }) {
  const can = scans.filter((s) => !running(s));
  const on = can.filter((s) => bulk.isPicked(s.id)).length;
  const some = on > 0 && on < can.length;
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = some;
  }, [some]);
  return (
    <label className={`-m-2 inline-flex items-center gap-2.5 p-2 text-small font-semibold text-heading ${can.length ? "cursor-pointer" : "opacity-50"}`} title={can.length ? undefined : "This scan is still running"}>
      <input ref={ref} type="checkbox" checked={can.length > 0 && on === can.length} disabled={!can.length || bulk.busy} aria-label={label} onChange={(e) => bulk.set(can, e.target.checked)} className="h-5 w-5 shrink-0 cursor-pointer accent-gold disabled:cursor-default" />
      {children}
    </label>
  );
}

const PILL = "t-pill inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 py-2.5 sm:px-4 text-small font-semibold transition-colors duration-300 disabled:opacity-60";

/** Floating bar while scans are ticked, plus the message with "Undo" afterwards. */
export function BulkBar({ bulk, mode }: { bulk: Bulk; mode: "list" | "trash" }) {
  const { picked, note, busy } = bulk;
  const [ask, setAsk] = useState(false);
  const { dismiss } = bulk;
  useEffect(() => {
    if (!note || note.error) return;
    const t = setTimeout(dismiss, 10_000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart the timer only for a new message
  }, [note]);

  return (
    <>
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
        {picked.length > 0 ? (
          <div role="group" aria-label="Actions for the selected scans" className="bulk-bar pointer-events-auto flex flex-wrap items-center justify-center gap-x-1 gap-y-2 rounded-[var(--radius-lg)] bg-brand-ink p-2.5 sm:gap-2 text-white sm:rounded-full sm:pl-5">
            <span className="w-full text-center text-small font-semibold tabular-nums sm:mr-2 sm:w-auto">{plural(picked.length, "scan")} selected</span>
            {mode === "list" ? (
              <button type="button" disabled={busy} onClick={() => bulk.run("trash", picked.map((s) => s.id))} className={`${PILL} bg-gold text-brand-ink`}>
                <TrashIcon size={16} /> {busy ? "Working…" : "Move to trash"}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => bulk.run("restore", picked.map((s) => s.id))} className={`${PILL} bg-gold text-brand-ink`}>
                <RestoreIcon size={16} /> {busy ? "Working…" : "Restore"}
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => setAsk(true)} className={`${PILL} border border-white/25 text-inverse-error [--bubble:var(--error-fill)] enabled:hover:text-white focus-visible:text-white`}>
              Delete forever
            </button>
            <button type="button" disabled={busy} onClick={bulk.clear} className={`${PILL} text-white enabled:hover:text-brand-ink focus-visible:text-brand-ink`}>
              Cancel
            </button>
          </div>
        ) : (
          note && (
            <div className="bulk-bar pointer-events-auto flex items-center gap-3 rounded-full bg-brand-ink py-2.5 pl-5 pr-2.5 text-small font-semibold text-white">
              {!note.error && <CheckIcon size={16} className="shrink-0 text-gold" />}
              <span className={note.error ? "text-inverse-error" : ""}>{note.text}</span>
              {note.undo && (
                <button type="button" disabled={busy} onClick={() => bulk.run("restore", note.undo!)} className={`${PILL} bg-gold text-brand-ink`}>
                  Undo
                </button>
              )}
              <button type="button" onClick={dismiss} className={`${PILL} text-white enabled:hover:text-brand-ink focus-visible:text-brand-ink`}>
                Close
              </button>
            </div>
          )
        )}
      </div>
      <p role="status" className="sr-only">
        {note?.text}
      </p>
      {ask && <DeleteDialog bulk={bulk} onClose={() => setAsk(false)} />}
    </>
  );
}

function DeleteDialog({ bulk, onClose }: { bulk: Bulk; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { picked, busy } = bulk;
  const people = picked.filter((s) => s.hasLead).length;
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => busy && e.preventDefault()} aria-labelledby="del-title" aria-describedby="del-text" className="bulk-dialog m-auto w-[min(460px,calc(100vw-32px))] rounded-[var(--radius-lg)] border border-line bg-surface p-6 text-ink md:p-7">
      <span aria-hidden className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] bg-error-soft text-error">
        <TrashIcon />
      </span>
      <h2 id="del-title" className="h-section mt-4 text-card">
        Delete {plural(picked.length, "scan")} forever?
      </h2>
      <div id="del-text" className="mt-2 space-y-2 text-body text-secondary">
        <p>Everything saved is removed from the database: the pages we read, the sources and the report. The visitor&rsquo;s report link stops working.</p>
        {people > 0 && (
          <p className="font-semibold text-error">
            {picked.length === 1 ? "It has" : people === 1 ? "1 of them has" : `${people} of them have`} a visitor&rsquo;s name and email. Those are deleted too.
          </p>
        )}
        <p>This cannot be undone.</p>
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {/* First in the dialog, so it gets the focus: pressing Enter by accident deletes nothing */}
        <button type="button" disabled={busy} onClick={() => ref.current?.close()} className={`${PILL} border border-line-strong text-heading`}>
          {picked.length === 1 ? "Keep it" : "Keep them"}
        </button>
        <button type="button" disabled={busy} onClick={() => bulk.run("delete", picked.map((s) => s.id), () => ref.current?.close())} className={`${PILL} bg-error text-white [--bubble:var(--error-fill)]`}>
          <TrashIcon size={16} /> {busy ? "Deleting…" : "Delete forever"}
        </button>
      </div>
    </dialog>
  );
}
