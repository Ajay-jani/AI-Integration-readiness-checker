import { z } from "zod";

/** The exact consent wording shown next to the checkbox. Stored with each lead as proof of consent. */
export const CONSENT_TEXT =
  "I agree that Encircle Technologies may store my name and email with this scan and contact me about the results and related services. I can ask for my details to be deleted at any time.";

export const LeadInput = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100, "Please keep your name under 100 characters"),
  email: z.string().trim().toLowerCase().max(200).pipe(z.email("Please enter a valid email address")),
  consent: z.literal("on", { error: "Please tick the box so we can store your details and send the audit" }),
  // Honeypot: real visitors never see or fill this field.
  company_website: z.string().max(0).optional().or(z.literal("")),
});
export type LeadInputT = z.infer<typeof LeadInput>;
