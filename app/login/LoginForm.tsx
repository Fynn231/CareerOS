"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { signInAction, signUpAction, type AuthFormState } from "./actions";
import { PasswordField } from "./PasswordField";

const initialState: AuthFormState = {};
const field = "min-h-11 rounded-md border border-slate-300 px-3 py-2 text-sm";

export function LoginForm({ recovery }: { recovery?: React.ReactNode }) {
  const [signInState, signInFormAction, signingIn] = useActionState(signInAction, initialState);
  const [signUpState, signUpFormAction, signingUp] = useActionState(signUpAction, initialState);
  const [mismatch, setMismatch] = useState(false);

  // Submitting through the action directly makes React clear every field once the server answers, even on an
  // error. Taking over the submit keeps what was typed, so a weak-password or rate-limit message does not
  // make anyone retype the email and both passwords.
  const submitWith = (formAction: (data: FormData) => void) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  // Compare as the person types, so the problem is visible before they submit.
  const checkMatch = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const confirm = String(data.get("confirmPassword") ?? "");
    setMismatch(confirm.length > 0 && confirm !== String(data.get("password") ?? ""));
  };

  return (
    <div className="mt-6 grid gap-6">
      <section>
        <h2 className="text-sm font-semibold text-slate-800">Sign in</h2>
        <form onSubmit={submitWith(signInFormAction)} className="mt-3 grid gap-3" aria-label="Sign in">
          <div className="grid gap-1">
            <label htmlFor="signin-email" className="text-xs font-medium text-slate-700">Email</label>
            <input id="signin-email" name="email" type="email" required autoComplete="email" className={field} />
          </div>
          <PasswordField name="password" label="Password" shortLabel="password" autoComplete="current-password" />
          <p role="alert" className="text-sm text-rose-600">{signInState.error}</p>
          {signInState.message && <p role="status" className="text-sm text-teal-700">{signInState.message}</p>}
          <button type="submit" disabled={signingIn} className="min-h-11 rounded-md border border-transparent bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-70">
            {signingIn ? "Signing in…" : "Sign in"}
          </button>
        </form>
        {recovery}
      </section>
      <section>
        <h2 className="text-sm font-semibold text-slate-800">Create account</h2>
        <form onSubmit={submitWith(signUpFormAction)} onChange={event => checkMatch(event.currentTarget)} onInput={event => checkMatch(event.currentTarget)} className="mt-3 grid gap-3" aria-label="Create account">
          <div className="grid gap-1">
            <label htmlFor="signup-email" className="text-xs font-medium text-slate-700">Email</label>
            <input id="signup-email" name="email" type="email" required autoComplete="email" className={field} />
          </div>
          <PasswordField name="password" label="Password (at least 8 characters)" shortLabel="password" autoComplete="new-password" minLength={8} />
          <PasswordField name="confirmPassword" label="Confirm password" shortLabel="confirm password" autoComplete="new-password" minLength={8} describedBy="signup-match" />
          <p id="signup-match" role="status" className="text-sm text-rose-600">{mismatch ? "The two passwords do not match." : ""}</p>
          <p role="alert" className="text-sm text-rose-600">{signUpState.error}</p>
          {signUpState.message && <p role="status" className="text-sm text-teal-700">{signUpState.message}</p>}
          <button type="submit" disabled={signingUp || mismatch} className="min-h-11 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-70">
            {signingUp ? "Creating account…" : "Sign up"}
          </button>
        </form>
      </section>
    </div>
  );
}
