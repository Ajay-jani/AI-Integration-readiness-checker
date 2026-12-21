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

/** Step 2: save name, email and consent, then email the full audit in the background and show the report. */
export async function submitLead(id: string, _prev: LeadState, form: FormData): Promise<LeadState> {
  if (!validId(id)) return { error: "This scan link is not valid." };
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  const parsed = LeadInput.safeParse(raw);
  if (!parsed.success) {
    if (raw.company_website) return { error: "Something went wrong. Please try again." };
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])), values: raw };
  }
  try {
    const { created } = await saveLead(id, { name: parsed.data.name, email: parsed.data.email });
    if (created) after(() => deliverAudit(id).catch((err) => console.error("[deliverAudit]", err)));
  } catch (err) {
    if (err instanceof LeadError) return { error: err.message, values: raw };
    console.error("[submitLead]", err);
    return { error: "Something went wrong saving your details. Please try again.", values: raw };
  }
  // Same URL: re-render the scan page, which now shows the unlocked report (step 3).
  refresh();
  return { done: true };
}

export interface WalkthroughState {
  done?: boolean;
  error?: string;
}

/** "Request a Live Prototype / Integration Walkthrough": sends the scanned address and findings to the team. */
export async function requestWalkthroughAction(id: string, prev: WalkthroughState): Promise<WalkthroughState> {
  if (prev.done) return prev;
  if (!validId(id)) return { error: "This scan link is not valid." };
  try {
    await requestWalkthrough(id);
    return { done: true };
  } catch (err) {
    if (err instanceof LeadError) return { error: err.message };
    console.error("[walkthrough]", err);
    return { error: "Something went wrong. Please try again or reply to the audit email." };
  }
}
