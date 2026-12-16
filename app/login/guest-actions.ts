'use server';

import { isAuthSessionMissingError } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getAppOrigin } from '@/lib/security/origin';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createSupabaseServerClient, getVerifiedUser } from '@/lib/supabase/server';
import { appOrigin, sandboxOrigin, sandboxEnabled } from '@/lib/supabase/sandbox.mjs';

export type GuestState = { error?: string; message?: string };
const denied = { error: 'Guest access requires the local sandbox and a valid request.' };
const retry = { error: 'Could not verify this change. Stay signed in and refresh before trying again.' };

async function allowed() {
  try {
    if (!sandboxEnabled() || getAppOrigin() !== appOrigin || getSupabasePublicConfig()?.url !== sandboxOrigin) return false;
    await assertSameOrigin();
    return true;
  } catch { return false; }
}

function single(form: FormData, key: string) {
  const values = form.getAll(key);
  return values.length === 1 && typeof values[0] === 'string' ? values[0] : '';
}

export async function startGuest(): Promise<GuestState> {
  if (!await allowed()) return denied;
  try {
    const client = await createSupabaseServerClient();
    if (!client) return denied;
    const prior = await client.auth.getUser();
    if (prior.data.user) return { error: 'Already signed in. Open your workspace to continue.' };
    if (!isAuthSessionMissingError(prior.error)) return retry;
    const created = await client.auth.signInAnonymously({ options: { data: { sandbox_setup: true } } });
    if (created.error || !created.data.user?.id || !created.data.session) return retry;
    const verified = await getVerifiedUser();
    if (verified.error || verified.user?.id !== created.data.user.id || verified.user?.is_anonymous !== true) {
      await client.auth.signOut({ scope: 'local' });
      return retry;
    }
  } catch { return retry; }
  redirect('/workspace');
}

// The provider links an identity to the verified guest. There is no owner_id
// input to a database write, no record transfer and no account merge.
export async function attachGuestEmail(_: GuestState, form: FormData): Promise<GuestState> {
  if (!await allowed()) return denied;
  const email = single(form, 'email').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{0,62}@example\.test$/.test(email)) {
    return { error: 'Use a new fictional address ending in @example.test.' };
  }
  try {
    const { user, client, error } = await getVerifiedUser();
    if (error || !client || !user?.is_anonymous || user.id !== single(form, 'guest')) return denied;
    const linked = await client.auth.updateUser({ email });
    if (linked.error || linked.data.user?.id !== user.id) return retry;
    const after = await getVerifiedUser();
    if (after.error || after.user?.id !== user.id) return retry;
    if (after.user.email !== email || !after.user.email_confirmed_at || after.user.is_anonymous !== false) {
      return { message: 'Email verification is pending. Stay signed in and check the local sandbox mail viewer, then refresh.' };
    }
  } catch { return retry; }
  redirect('/workspace');
}

export async function finishGuest(_: GuestState, form: FormData): Promise<GuestState> {
  if (!await allowed()) return denied;
  const password = single(form, 'password');
  if (password.length < 8 || password !== single(form, 'confirmPassword')) {
    return { error: 'Enter two matching passwords of at least 8 characters.' };
  }
  try {
    const { user, client, error } = await getVerifiedUser();
    // Metadata only controls the setup prompt. Identity and verified address
    // come from Auth, and updateUser can only act on this active session.
    if (error || !client || !user || user.id !== single(form, 'guest') || user.is_anonymous !== false ||
        !user.email_confirmed_at || !user.email?.endsWith('@example.test') || user.user_metadata.sandbox_setup !== true) return denied;
    const result = await client.auth.updateUser({ password, data: { sandbox_setup: false } });
    if (result.error || result.data.user?.id !== user.id) return retry;
    const after = await getVerifiedUser();
    if (after.error || after.user?.id !== user.id || after.user.email !== user.email ||
        after.user.is_anonymous !== false || after.user.user_metadata.sandbox_setup !== false) return retry;
  } catch { return retry; }
  return { message: 'Sign-in saved for this local account. Your records are still here.' };
}
