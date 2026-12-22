"use client";

import { useActionState } from "react";
import { OrbitRing } from "@/components/orbit-ring";
import { buttonClass } from "@/components/ui";
import { signIn, type LoginState } from "./actions";

const field = "mt-1.5 w-full rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3.5 py-2.5 text-lead focus:border-gold-text focus:outline-none focus:ring-2 focus:ring-gold-soft";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      {state.error && (
        <p role="alert" className="rounded-[var(--radius-sm)] bg-error-soft px-3 py-2 text-small text-error">
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="username" className="block text-small font-semibold text-heading">
          Username
        </label>
        <input id="username" name="username" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} defaultValue={state.username} className={field} />
      </div>
      <div>
        <label htmlFor="password" className="block text-small font-semibold text-heading">
          Password
        </label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={field} />
      </div>
      <button type="submit" disabled={pending} className={`${buttonClass("gold")} w-full`}>
        {pending ? "Signing in…" : "Sign in"}
        <OrbitRing />
      </button>
    </form>
  );
}
