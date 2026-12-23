"use client";

import { buttonClass } from "./ui";

/** One friendly message for every unexpected error. The technical text stays in the server log. */
export function ErrorMessage({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-xl py-10 text-center md:py-16">
      <h1 className="h-display text-title">Something went wrong on our side</h1>
      <p className="mt-3 text-secondary">Please try again in a few minutes. Nothing was changed on your website.</p>
      <button type="button" onClick={() => retry()} className={`${buttonClass("gold")} mt-6`}>
        Try again
      </button>
    </div>
  );
}
