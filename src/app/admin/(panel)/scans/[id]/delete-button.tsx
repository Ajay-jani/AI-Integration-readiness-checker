"use client";

import { useFormStatus } from "react-dom";
import { TrashIcon } from "@/components/icons";
import { OrbitRing } from "@/components/orbit-ring";
import { buttonClass } from "@/components/ui";
import { deleteAssessmentAction } from "./actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    // Outlined like every other button (orbit ring), in red because it is destructive.
    <button type="submit" className={`${buttonClass("secondary")} text-error`} disabled={pending} aria-busy={pending}>
      <TrashIcon />
      {pending ? "Deleting…" : "Delete"}
      <OrbitRing />
    </button>
  );
}

/** Deleting is permanent (scan, report and lead), so the browser asks once before the form is sent. */
export function DeleteScanButton({ id }: { id: string }) {
  return (
    <form
      action={deleteAssessmentAction}
      onSubmit={(e) => {
        const msg = "Delete this scan, its report and the visitor's details (if any)? This cannot be undone.";
        if (!window.confirm(msg)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Submit />
    </form>
  );
}
