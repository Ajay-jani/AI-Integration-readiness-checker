"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { deleteAssessment } from "@/lib/pipeline/housekeeping";

/** Permanently deletes a scan with its report and lead (test data, or a visitor's deletion request). */
export async function deleteAssessmentAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin");
  await deleteAssessment(id);
  redirect("/admin");
}
