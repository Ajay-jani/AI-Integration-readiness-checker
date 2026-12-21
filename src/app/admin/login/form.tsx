"use client";

import { useActionState } from "react";
import { OrbitRing } from "@/components/orbit-ring";
import { buttonClass } from "@/components/ui";
import { signIn, type LoginState } from "./actions";

const field = "mt-1.5 w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2.5 text-[15px] focus:border-gold-text focus:outline-none focus:ring-2 focus:ring-gold-soft";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      {state.error && (
        <p role="alert" className="rounded-[var(--radius-sm)] bg-error-soft px-3 py-2 text-[13.5px] text-error">
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="email" className="block text-[14px] font-semibold text-heading">
          Email
        </label>
        <input id="email" name="email" type="email" required autoComplete="username" defaultValue={state.email} className={field} />
      </div>
      <div>
        <label htmlFor="password" className="block text-[14px] font-semibold text-heading">
          Password
        </label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={field} />
      </div>
      <button type="submit" disabled={pending} className={`${buttonClass("primary")} w-full`}>
        {pending ? "Signing in…" : "Sign in"}
        <OrbitRing />
      </button>
    </form>
  );
}
