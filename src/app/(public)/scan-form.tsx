"use client";

import { useActionState } from "react";
import { OrbitRing } from "@/components/orbit-ring";
import { buttonClass } from "@/components/ui";
import { BUSINESS_TYPES, OBJECTIVES, OBJECTIVE_IDS } from "@/lib/intel/objectives";
import { startScan, type ScanState } from "./actions";

const select = "mt-1.5 w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 py-2.5 text-[14.5px] text-ink focus:border-gold-text focus:outline-none focus:ring-2 focus:ring-gold-soft";

/** Step 1 — the website address (required) plus business type and main objective (both optional). */
export function ScanForm() {
  const [state, action, pending] = useActionState<ScanState, FormData>(startScan, {});
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate className="text-left">
      {state.error && (
        <p role="alert" className="mb-4 rounded-[var(--radius-sm)] bg-error-soft px-4 py-3 text-[14px] text-error">
          {state.error}
        </p>
      )}
      <label htmlFor="url" className="block text-[14px] font-semibold text-heading">
        Your website or web app address
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <input
          id="url"
          name="url"
          type="text"
          inputMode="url"
          autoComplete="url"
          required
          placeholder="www.yourstore.com"
          defaultValue={v.url}
          aria-invalid={Boolean(err.url)}
          aria-describedby={err.url ? "url-error" : "url-hint"}
          className="min-w-0 flex-1 rounded-full border border-line-strong bg-surface px-5 py-3.5 text-[16px] text-ink placeholder:text-muted focus:border-gold-text focus:outline-none focus:ring-4 focus:ring-gold-soft"
        />
        <button type="submit" disabled={pending} className={`${buttonClass("gold")} sm:px-8`}>
          {pending ? "Starting…" : "Scan my website"}
          <OrbitRing />
        </button>
      </div>
      {err.url ? (
        <p id="url-error" role="alert" className="mt-2 text-[13.5px] font-medium text-error">
          {err.url}
        </p>
      ) : (
        <p id="url-hint" className="mt-2 text-[13px] text-muted">
          Free · about a minute · we read public pages only and never log in or change anything.
        </p>
      )}

      <div className="mt-5 grid gap-4 border-t border-divider pt-5 sm:grid-cols-2">
        <div>
          <label htmlFor="businessType" className="block text-[13.5px] font-semibold text-heading">
            Business type <span className="font-normal text-muted">(optional)</span>
          </label>
          <select id="businessType" name="businessType" defaultValue={v.businessType ?? ""} className={select}>
            <option value="">Choose…</option>
            {BUSINESS_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="objective" className="block text-[13.5px] font-semibold text-heading">
            Main objective <span className="font-normal text-muted">(optional)</span>
          </label>
          <select id="objective" name="objective" defaultValue={v.objective ?? ""} className={select}>
            <option value="">Choose…</option>
            {OBJECTIVE_IDS.map((id) => (
              <option key={id} value={id}>
                {OBJECTIVES[id].label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {/* Honeypot for bots — hidden from people and assistive tech */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="company_website">Company website</label>
        <input id="company_website" name="company_website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
    </form>
  );
}
