"use client";

import { useEffect } from "react";

let last: { id: string; step: number } | null = null;

/**
 * The scan page changes from scanning to details to report without a page load, so the browser keeps the old scroll
 * position and the visitor would land in the middle of the next step. A new step therefore starts at the top.
 * A reload or a first visit is left alone.
 */
export function TopOnStep({ id, step }: { id: string; step: number }) {
  useEffect(() => {
    if (last?.id === id && last.step !== step) window.scrollTo({ top: 0, behavior: "instant" });
    last = { id, step };
  }, [id, step]);
  return null;
}
