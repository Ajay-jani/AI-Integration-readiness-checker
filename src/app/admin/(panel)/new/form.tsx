"use client";

import { useActionState } from "react";
import { BrandSelect } from "@/components/brand-select";
import { createAssessmentAction, type NewAssessmentState } from "./actions";

const DEPTHS = [
  { value: "10", label: "Quick - up to 10 pages" },
  { value: "25", label: "Standard - up to 25 pages" },
  { value: "50", label: "Full - up to 50 pages" },
];
const field = "mt-1.5 w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2.5 text-lead text-ink placeholder:text-muted focus:border-gold-line focus:outline-none focus:ring-2 focus:ring-gold-soft";
const label = "block text-small font-semibold text-heading";
const hint = "mt-1 text-caption text-muted";

export function NewAssessmentForm() {
  const [state, action, pending] = useActionState<NewAssessmentState, FormData>(createAssessmentAction, {});
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-6" noValidate>
      {state.error && (
        <p role="alert" className="rounded-[var(--radius-sm)] bg-error-soft px-4 py-3 text-small text-error">
          {state.error}
        </p>
      )}

      <div>
        <label htmlFor="url" className={label}>
          Website address
        </label>
        <input
          id="url"
          name="url"
          type="text"
          inputMode="url"
          autoComplete="url"
          required
          placeholder="clientcompany.com"
          defaultValue={v.url}
          aria-invalid={Boolean(err.url)}
          aria-describedby={err.url ? "url-error" : "url-hint"}
          className={field}
        />
        {err.url ? (
          <p id="url-error" role="alert" className="mt-1.5 text-caption font-medium text-error">
            {err.url}
          </p>
        ) : (
          <p id="url-hint" className={hint}>
            It must be public. Internal and private addresses are blocked.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="context" className={label}>
          What do you know about them? <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="context"
          name="context"
          rows={4}
          defaultValue={v.context}
          placeholder="For example: sells heating systems, answers quotes by email, wants to reply faster."
          aria-describedby="context-hint"
          className={field}
        />
        <p id="context-hint" className={hint}>
          The report shows this as your note. Leave out personal data and passwords.
        </p>
        {err.context && <p className="mt-1.5 text-caption font-medium text-error">{err.context}</p>}
      </div>

      <details className="rounded-[var(--radius-md)] border border-line bg-surface-warm px-4 py-3">
        <summary className="cursor-pointer text-small font-semibold text-heading">Add technical notes from the client (kept private)</summary>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="documentLabel" className={label}>
              Document name
            </label>
            <input id="documentLabel" name="documentLabel" type="text" maxLength={80} defaultValue={v.documentLabel} placeholder="API overview, architecture notes…" className={field} />
          </div>
          <div>
            <label htmlFor="documentText" className={label}>
              Paste the text
            </label>
            <textarea id="documentText" name="documentText" rows={6} defaultValue={v.documentText} aria-describedby="doc-hint" className={`${field} font-mono text-caption`} />
            <p id="doc-hint" className={hint}>
              For example an API overview. It stays private and is never sent to an AI service that may learn from it, so AI may be skipped for this scan.
            </p>
            {err.documentText && <p className="mt-1.5 text-caption font-medium text-error">{err.documentText}</p>}
          </div>
        </div>
      </details>

      <div>
        <label htmlFor="maxPages" className={label}>
          How much to read
        </label>
        <BrandSelect id="maxPages" name="maxPages" options={DEPTHS} defaultValue={v.maxPages ?? "50"} className="mt-1.5 max-w-xs" />
        <p className={hint}>A few pages of every kind are read first: services, products, pricing, help. A slow website may stop at 25.</p>
      </div>

      <div className="flex items-center gap-3 border-t border-divider pt-6">
        <button type="submit" disabled={pending} className={"t-btn t-btn--gold"}>
          {pending ? "Starting…" : "Start the scan"}
        </button>
        <p className="text-caption text-muted" aria-live="polite">
          {pending ? "Checking the address…" : "Usually 1 to 5 minutes."}
        </p>
      </div>
    </form>
  );
}
