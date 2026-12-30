'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { PasswordField } from './PasswordField';
import { attachGuestEmail, finishGuest, startGuest, type GuestState } from './guest-actions';

const button = 'min-h-11 rounded-md border border-transparent bg-accent px-4 py-2 font-medium text-on-accent disabled:opacity-70';
function Feedback({ state }: { state: GuestState }) {
  return <>{state.error && <p role="alert">{state.error}</p>}{state.message && <p role="status">{state.message}</p>}</>;
}

export function GuestStart() {
  const [state, action, pending] = useActionState(startGuest, {});
  return <form action={action} className="mt-5 grid gap-2 border-t border-slate-300 pt-4">
    <p>Try the workspace with fictional data. Add a sign-in before leaving or you may lose access.</p>
    <button className={button} disabled={pending}>{pending ? 'Opening…' : 'Start as guest'}</button>
    <Feedback state={state} />
    {state.error && <Link href="/workspace" className="underline">Open workspace</Link>}
  </form>;
}

export function GuestSetup({ id, needsEmail, complete = false }: { id: string; needsEmail: boolean; complete?: boolean }) {
  const [state, action, pending] = useActionState(needsEmail ? attachGuestEmail : finishGuest, {});
  // Keep the action state mounted through the server refresh. A normal sign-in
  // has no success state and must never see the setup form.
  if (complete) return state.message ? <Feedback state={state} /> : null;
  return <section className="grid gap-3 rounded-xl border border-slate-300 bg-white p-5">
    <h2 className="text-xl font-bold">Keep your guest workspace</h2>
    {!needsEmail && state.message ? <Feedback state={state} /> : <form action={action} className="grid max-w-md gap-3">
      <input type="hidden" name="guest" value={id} />
      {needsEmail ? <label className="grid gap-1">Fictional email
        <input name="email" type="email" autoComplete="off" required placeholder="river2@example.test"
          className="min-h-11 min-w-0 rounded-md border border-slate-400 px-3" />
      </label> : <>
        <PasswordField name="password" label="New sandbox password" shortLabel="password" minLength={8} autoComplete="new-password" />
        <PasswordField name="confirmPassword" label="Confirm sandbox password" shortLabel="confirmation" minLength={8} autoComplete="new-password" />
      </>}
      <button className={button} disabled={pending}>{pending ? 'Checking…' : needsEmail ? 'Attach email' : 'Save sign-in'}</button>
      <Feedback state={state} />
      <p>Stay signed in until you finish both steps. A sandbox reset clears all local accounts.</p>
    </form>}
  </section>;
}
