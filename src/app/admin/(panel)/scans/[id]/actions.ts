"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { restoreScans, trashScans } from "@/lib/pipeline/housekeeping";

/** The button on a scan's own page: into the trash (back to the list), or out of it (stay here). */
export async function trashScanAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin");
  const restore = form.get("op") === "restore";
  await (restore ? restoreScans : trashScans)([id]);
  revalidatePath("/admin", "layout");
  redirect(restore ? `/admin/scans/${id}` : "/admin");
}
