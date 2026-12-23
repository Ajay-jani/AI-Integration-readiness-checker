"use server";

import { after } from "next/server";
import { refresh } from "next/cache";
import { deliverAudit, LeadError, requestWalkthrough, saveLead } from "@/lib/leads/service";
import { LeadInput } from "@/lib/leads/validation";

export interface LeadState {
  done?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
}

const validId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** Saves name, email and consent (and the demo request, if asked), then emails the PDF in the background. */
export async function submitLead(id: string, _prev: LeadState, form: FormData): Promise<LeadState> {
  if (!validId(id)) return { error: "This scan link is not valid." };
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  const parsed = LeadInput.safeParse(raw);
  if (!parsed.success) {
    if (raw.leave_empty) return { error: "Something went wrong. Please try again." };
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])), values: raw };
  }
  try {
    const { created } = await saveLead(id, { name: parsed.data.name, email: parsed.data.email });
    // The details are saved at this point: a problem with the demo request must not look like a failed form
    if (parsed.data.demo) await requestWalkthrough(id).catch((err) => console.error("[walkthrough]", err));
    if (created) after(() => deliverAudit(id).catch((err) => console.error("[deliverAudit]", err)));
  } catch (err) {
    if (err instanceof LeadError) return { error: err.message, values: raw };
    console.error("[submitLead]", err);
    return { error: "Something went wrong saving your details. Please try again.", values: raw };
  }
  // Same URL: re-render the scan page, which now offers the PDF.
  refresh();
  return { done: true };
}

export interface WalkthroughState {
  done?: boolean;
  error?: string;
}

/** "Ask for a free demo": sends the scanned address and findings to the team. */
export async function requestWalkthroughAction(id: string, prev: WalkthroughState): Promise<WalkthroughState> {
  if (prev.done) return prev;
  if (!validId(id)) return { error: "This scan link is not valid." };
  try {
    await requestWalkthrough(id);
    return { done: true };
  } catch (err) {
    if (err instanceof LeadError) return { error: err.message };
    console.error("[walkthrough]", err);
    return { error: "Something went wrong. Please try again in a minute." };
  }
}
