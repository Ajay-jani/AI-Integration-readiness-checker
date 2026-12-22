"use client";

import { useFormStatus } from "react-dom";
import { RestoreIcon, TrashIcon } from "@/components/icons";
import { trashScanAction } from "./actions";

function Submit({ trashed }: { trashed: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="t-btn" disabled={pending} aria-busy={pending}>
      {trashed ? <RestoreIcon size={16} /> : <TrashIcon size={16} />}
      {pending ? "Working…" : trashed ? "Restore" : "Move to trash"}
    </button>
  );
}

/** No question asked: the trash can be undone. Deleting forever is done from the list or the trash. */
export function TrashScanButton({ id, trashed }: { id: string; trashed: boolean }) {
  return (
    <form action={trashScanAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={trashed ? "restore" : "trash"} />
      <Submit trashed={trashed} />
    </form>
  );
}
