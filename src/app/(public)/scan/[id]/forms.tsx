"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { ArrowRightIcon, CalendarIcon, CheckIcon } from "@/components/icons";
import { Honeypot } from "@/components/honeypot";
import { OrbitRing } from "@/components/orbit-ring";
import { buttonClass } from "@/components/ui";
import { CONSENT_TEXT } from "@/lib/leads/validation";
import { requestWalkthroughAction, submitLead, type LeadState, type WalkthroughState } from "./actions";

const field = "mt-1.5 w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2.5 text-lead text-ink placeholder:text-muted focus:border-gold-line focus:outline-none focus:ring-2 focus:ring-gold-soft";

/** Name, email and explicit consent, below the ideas: for the PDF (also emailed when email is set up) and a demo. */
export function LeadForm({ id, emailOn }: { id: string; emailOn: boolean }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(submitLead.bind(null, id), {});
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  // After a mistake, go to the first field that needs fixing
  useEffect(() => {
    const first = ["name", "email", "consent"].find((f) => state.fieldErrors?.[f]);
    if (first) document.querySelector<HTMLElement>(`input[name="${first}"]`)?.focus();
  }, [state]);
  return (
    <form action={action} noValidate className="space-y-4">
      {state.error && (
        <p role="alert" className="rounded-[var(--radius-sm)] bg-error-soft px-3 py-2 text-small text-error">
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="name" className="block text-small font-semibold text-heading">
          Your name
        </label>
        <input id="name" name="name" type="text" autoComplete="name" required defaultValue={v.name} aria-invalid={Boolean(err.name)} aria-describedby={err.name ? "name-error" : undefined} className={field} />
        {err.name && (
          <p id="name-error" className="mt-1 text-caption font-medium text-error">
            {err.name}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="email" className="block text-small font-semibold text-heading">
          Work email
        </label>
        <input id="email" name="email" type="email" autoComplete="email" required defaultValue={v.email} aria-invalid={Boolean(err.email)} aria-describedby={err.email ? "email-error" : "email-hint"} className={field} />
        {err.email ? (
          <p id="email-error" className="mt-1 text-caption font-medium text-error">
            {err.email}
          </p>
        ) : (
          <p id="email-hint" className="mt-1 text-caption text-muted">
            {emailOn ? "We send the PDF here." : "So the Encircle team can follow up on your results."}
          </p>
        )}
      </div>
      <div>
        <label className="flex items-start gap-3 text-small text-secondary">
          <input name="consent" type="checkbox" required defaultChecked={v.consent === "on"} aria-invalid={Boolean(err.consent)} className="mt-0.5 h-4 w-4 shrink-0 accent-gold-hover" />
          <span>
            {CONSENT_TEXT}{" "}
            <Link href="/privacy" className="text-gold-text underline underline-offset-2">
              Privacy notice
            </Link>
          </span>
        </label>
        {err.consent && <p className="mt-1 text-caption font-medium text-error">{err.consent}</p>}
      </div>
      <Honeypot />
      {/* Two ways to send the same form; the pressed button's name tells the server whether a demo is wanted */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button type="submit" disabled={pending} className={buttonClass("gold")}>
          {pending ? "One moment…" : "Get my PDF"}
          <OrbitRing />
        </button>
        <button type="submit" name="demo" value="on" disabled={pending} className={buttonClass("secondary")}>
          Get my PDF and a free demo
          <OrbitRing />
        </button>
      </div>
    </form>
  );
}

/** The plan's call to action. Sends the scanned address and findings to the Encircle team. */
export function WalkthroughButton({ id, alreadyRequested }: { id: string; alreadyRequested: boolean }) {
  const [state, action, pending] = useActionState<WalkthroughState, FormData>(requestWalkthroughAction.bind(null, id), { done: alreadyRequested });
  if (state.done) {
    return (
      <p role="status" className="flex items-center gap-3.5 rounded-[var(--radius-card)] border border-gold/45 bg-gold/10 px-5 py-4 text-body font-semibold leading-snug text-white lg:max-w-[360px]">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold text-brand-ink">
          <CheckIcon />
        </span>
        Request sent - the Encircle team will contact you to arrange it.
      </p>
    );
  }
  return (
    <form action={action}>
      {state.error && (
        <p role="alert" className="mb-2 text-small text-inverse-error">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${buttonClass("gold")} max-sm:w-full max-sm:whitespace-normal max-sm:px-5`}>
        <CalendarIcon className="shrink-0" />
        {pending ? "Sending…" : "Ask for a free demo"}
        <ArrowRightIcon className="shrink-0" />
        <OrbitRing />
      </button>
    </form>
  );
}
