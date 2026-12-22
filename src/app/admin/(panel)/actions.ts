"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { deleteScans, restoreScans, trashScans } from "@/lib/pipeline/housekeeping";

const Input = z.object({ op: z.enum(["trash", "restore", "delete"]), ids: z.array(z.uuid()).min(1).max(200) });
export type BulkOp = z.infer<typeof Input>["op"];
export type BulkResult = { ok: true; done: string[] } | { ok: false; error: string };

/** Moves scans to the trash, restores them, or deletes them for good. `done` lists the scans that really changed. */
export async function bulkScansAction(op: BulkOp, ids: string[]): Promise<BulkResult> {
  await requireAdmin();
  const input = Input.safeParse({ op, ids });
  if (!input.success) return { ok: false, error: "Select between 1 and 200 scans and try again." };
  const run = { trash: trashScans, restore: restoreScans, delete: deleteScans }[input.data.op];
  try {
    const done = await run(input.data.ids);
    revalidatePath("/admin", "layout"); // the list, the trash and its count
    return { ok: true, done };
  } catch (err) {
    console.error("[bulk scans]", input.data.op, (err as Error).message);
    return { ok: false, error: "Something went wrong and we could not finish. Please try again." };
  }
}
