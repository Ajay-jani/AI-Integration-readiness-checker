"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/config/env";
import { BUSINESS_TYPES, OBJECTIVE_IDS } from "@/lib/intel/objectives";
import { createAssessment, UserInputError } from "@/lib/pipeline/service";
import { clientIp, hashIp } from "@/lib/security/rate-limit";
import { sessionSecret } from "@/lib/auth/session";

export interface ScanState {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
}

const Input = z.object({
  url: z.string().trim().min(3, "Enter your website address, for example yourstore.com").max(2048, "That address is too long. Enter just the main address, for example yourstore.com"),
  businessType: z.union([z.enum(BUSINESS_TYPES), z.literal("")]).optional(),
  objective: z.union([z.enum(OBJECTIVE_IDS as [string, ...string[]]), z.literal("")]).optional(),
  // Honeypot: hidden from people; bots that fill every field are ignored.
  company_website: z.string().max(0).optional().or(z.literal("")),
});

/** Step 1 of the public tool: validate, rate-limit per visitor, start the scan, go to the scan page. */
export async function startScan(_prev: ScanState, form: FormData): Promise<ScanState> {
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  const parsed = Input.safeParse(raw);
  if (!parsed.success) {
    if (raw.company_website) return { error: "Something went wrong. Please try again.", values: raw };
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])), values: raw };
  }
  const h = await headers();
  let id: string;
  try {
    id = await createAssessment({
      url: parsed.data.url,
      businessType: parsed.data.businessType || undefined,
      objective: parsed.data.objective || undefined,
      origin: "public",
      ipHash: hashIp(clientIp(h), sessionSecret()),
      maxPages: env().CRAWL_MAX_PAGES,
    });
  } catch (err) {
    if (err instanceof UserInputError) return { fieldErrors: { url: err.message }, values: raw };
    console.error("[startScan]", err);
    return { error: "Something went wrong starting the scan. Please try again.", values: raw };
  }
  redirect(`/scan/${id}`);
}
