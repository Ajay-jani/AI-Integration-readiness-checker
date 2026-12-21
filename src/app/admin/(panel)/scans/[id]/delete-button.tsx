"use client";

import { useFormStatus } from "react-dom";
import { buttonClass } from "@/components/ui";
import { deleteAssessmentAction } from "./actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={buttonClass("ghost")} disabled={pending} aria-busy={pending}>
      {pending ? "Deleting…" : "Delete"}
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
