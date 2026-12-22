"use client";

import { useActionState, useEffect } from "react";
import { BrandSelect } from "@/components/brand-select";
import { OrbitRing } from "@/components/orbit-ring";
import { buttonClass } from "@/components/ui";
import { BUSINESS_TYPES, OBJECTIVES, OBJECTIVE_IDS } from "@/lib/intel/objectives";
import { startScan, type ScanState } from "./actions";

const NONE = { value: "", label: "Choose…" };
const TYPES = [NONE, ...BUSINESS_TYPES.map((t) => ({ value: t, label: t }))];
const GOALS = [NONE, ...OBJECTIVE_IDS.map((id) => ({ value: id, label: OBJECTIVES[id].label }))];

/** Step 1 - the website address (required) plus business type and main objective (both optional). */
export function ScanForm() {
  const [state, action, pending] = useActionState<ScanState, FormData>(startScan, {});
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  // After a mistake, put the cursor back in the field so the visitor can simply type
  useEffect(() => {
    if (state.fieldErrors?.url) document.getElementById("url")?.focus();
  }, [state]);
  // "Start free scan" in the header: on this page the form is often already in view, so the button would seem to do
  // nothing. Focusing the field shows where to type.
  useEffect(() => {
    const focusField = () => document.getElementById("url")?.focus({ preventScroll: true });
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('a[href="/#scan"]')) focusField();
    };
    if (location.hash === "#scan") focusField();
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return (
    <form action={action} noValidate className="text-left">
      {state.error && (
        <p role="alert" className="mb-4 rounded-[var(--radius-sm)] bg-error-soft px-4 py-3 text-small text-error">
          {state.error}
        </p>
      )}
      <label htmlFor="url" className="block text-small font-semibold text-heading">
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
          className="min-w-0 flex-1 rounded-full border border-line-strong bg-surface px-5 py-3.5 text-lead text-ink placeholder:text-muted focus:border-gold-text focus:outline-none focus:ring-4 focus:ring-gold-soft"
        />
        <button type="submit" disabled={pending} className={`${buttonClass("gold")} sm:px-8`}>
          {pending ? "Starting…" : "Scan my website"}
          <OrbitRing />
        </button>
      </div>
      {err.url ? (
        <p id="url-error" role="alert" className="mt-2 text-small font-medium text-error">
          {err.url}
        </p>
      ) : (
        <p id="url-hint" className="mt-2 text-caption text-muted">
          Free · 1 to 4 minutes · we read public pages only and never log in or change anything.
        </p>
      )}

      <div className="mt-5 grid gap-4 border-t border-divider pt-5 sm:grid-cols-2">
        <div>
          <label htmlFor="businessType" className="block text-small font-semibold text-heading">
            Business type <span className="font-normal text-muted">(optional)</span>
          </label>
          <BrandSelect id="businessType" name="businessType" options={TYPES} defaultValue={v.businessType} className="mt-1.5" />
        </div>
        <div>
          <label htmlFor="objective" className="block text-small font-semibold text-heading">
            Main objective <span className="font-normal text-muted">(optional)</span>
          </label>
          <BrandSelect id="objective" name="objective" options={GOALS} defaultValue={v.objective} className="mt-1.5" />
        </div>
      </div>
      {/* Honeypot for bots - hidden from people and assistive tech */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="company_website">Company website</label>
        <input id="company_website" name="company_website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
    </form>
  );
}
