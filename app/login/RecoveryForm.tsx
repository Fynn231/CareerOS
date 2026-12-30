"use client";

import { useActionState } from "react";
import Link from "next/link";
import { requestReset, finishReset } from "./recovery";
import { PasswordField } from "./PasswordField";
import type { AuthFormState } from "./actions";

export function RecoveryForm({ finish = false }: { finish?: boolean }) {
  const [state, action, pending] = useActionState(finish ? finishReset : requestReset, {} as AuthFormState);
  return <form action={action} aria-label="Password recovery" className="grid gap-3 py-4">
    {finish ? <>
      <PasswordField label="New password" shortLabel="new password" name="password" autoComplete="new-password" minLength={8} />
      <PasswordField label="Confirm new password" shortLabel="confirmation" name="confirmPassword" autoComplete="new-password" minLength={8} />
      <p>Use at least eight characters.</p>
    </> : <label className="grid gap-1">Fictional account email
      <input name="email" type="email" autoComplete="email" required placeholder="river@example.test"
        className="min-h-11 rounded-md border border-slate-400 px-3" />
    </label>}
    <button type="submit" disabled={pending} className="min-h-11 bg-accent px-3 text-on-accent">
      {pending ? "Checking…" : finish ? "Save password" : "Request local link"}
    </button>
    {state.error && <p role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
    {finish && <Link className="inline-flex min-h-11 items-center underline" href="/login">Back to sign in</Link>}
  </form>;
}
