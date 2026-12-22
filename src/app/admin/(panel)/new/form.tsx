"use client";

import { useActionState } from "react";
import { OrbitRing } from "@/components/orbit-ring";
import { buttonClass } from "@/components/ui";
import { createAssessmentAction, type NewAssessmentState } from "./actions";

const field = "mt-1.5 w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2.5 text-lead text-ink placeholder:text-muted focus:border-gold-text focus:outline-none focus:ring-2 focus:ring-gold-soft";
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
          Website or application URL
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
            Public http(s) sites only. Internal, local and private-network addresses are blocked for security.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="context" className={label}>
          Business context <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="context"
          name="context"
          rows={4}
          defaultValue={v.context}
          placeholder="e.g. Mid-size HVAC distributor; sales team handles quotes by email; goal is faster response times."
          aria-describedby="context-hint"
          className={field}
        />
        <p id="context-hint" className={hint}>
          Used as assessor-provided evidence and cited as such. Don&rsquo;t include personal data or secrets.
        </p>
        {err.context && <p className="mt-1.5 text-caption font-medium text-error">{err.context}</p>}
      </div>

      <details className="rounded-[var(--radius-md)] border border-line bg-surface-warm px-4 py-3">
        <summary className="cursor-pointer text-small font-semibold text-heading">Add technical documentation (confidential)</summary>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="documentLabel" className={label}>
              Document name
            </label>
            <input id="documentLabel" name="documentLabel" type="text" maxLength={80} defaultValue={v.documentLabel} placeholder="API overview, architecture notes…" className={field} />
          </div>
          <div>
            <label htmlFor="documentText" className={label}>
              Paste documentation text
            </label>
            <textarea id="documentText" name="documentText" rows={6} defaultValue={v.documentText} aria-describedby="doc-hint" className={`${field} font-mono text-caption`} />
            <p id="doc-hint" className={hint}>
              API specs, architecture notes, system descriptions. Stored as confidential evidence. With a free AI tier, AI stages will be skipped rather
              than sending this text to a provider that may train on it.
            </p>
            {err.documentText && <p className="mt-1.5 text-caption font-medium text-error">{err.documentText}</p>}
          </div>
        </div>
      </details>

      <div>
        <label htmlFor="maxPages" className={label}>
          Crawl depth
        </label>
        <select id="maxPages" name="maxPages" defaultValue={v.maxPages ?? "25"} className={`${field} max-w-xs`}>
          <option value="10">Quick — up to 10 pages</option>
          <option value="25">Standard — up to 25 pages</option>
        </select>
        <p className={hint}>Key business pages are visited first (about, services, products, pricing, support, docs).</p>
      </div>

      <div className="flex items-center gap-3 border-t border-divider pt-6">
        <button type="submit" disabled={pending} className={buttonClass("gold")}>
          {pending ? "Starting…" : "Start assessment"}
          <OrbitRing />
        </button>
        <p className="text-caption text-muted" aria-live="polite">
          {pending ? "Validating the address and queueing the analysis…" : "Typically 1–3 minutes."}
        </p>
      </div>
    </form>
  );
}
