"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { createAssessment, UserInputError } from "@/lib/pipeline/service";

export interface NewAssessmentState {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
}

const Input = z.object({
  url: z.string().trim().min(3, "Enter the website address").max(2048),
  context: z.string().max(4000, "Keep context under 4,000 characters").optional(),
  documentText: z.string().max(200_000, "Documentation is limited to 200,000 characters").optional(),
  documentLabel: z.string().max(80).optional(),
  maxPages: z.coerce.number().int().min(3).max(200).optional(),
});

export async function createAssessmentAction(_prev: NewAssessmentState, form: FormData): Promise<NewAssessmentState> {
  await requireAdmin();
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  const parsed = Input.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])), values: raw };
  }
  let id: string;
  try {
    id = await createAssessment({ ...parsed.data, origin: "admin" });
  } catch (err) {
    if (err instanceof UserInputError) return { fieldErrors: { url: err.message }, values: raw };
    console.error("[createAssessment]", err);
    return { error: "Something went wrong starting the assessment. Please try again.", values: raw };
  }
  redirect(`/admin/scans/${id}`);
}
