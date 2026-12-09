"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { readEventInput } from '@/lib/record-event-input';

export type RecordEventState = { error?: string; message?: string };

export async function recordEventAction(_prev: RecordEventState, form: FormData): Promise<RecordEventState> {
  try { await assertSameOrigin(); } catch { return { error: 'Invalid request origin.' }; }
  let verified: Awaited<ReturnType<typeof getVerifiedUser>>;
  try { verified = await getVerifiedUser(); } catch { return { error: 'You must be signed in.' }; }
  const { user, client, error } = verified;
  if (error || !user || !client) return { error: 'You must be signed in.' };

  const input = readEventInput(form, user.id);
  if (!input.ok) return { error: input.error };
  try {
    const result = await client.from('application_events').insert(input.row).select('id');
    if (result.error) {
      if (result.error.code === '23505') return { message: 'That event was already recorded. Nothing changed.' };
      if (result.error.code === '23503') return { error: 'That application was not found.' };
      return { error: 'Unable to record the event.' };
    }
    if (!Array.isArray(result.data) || result.data.length !== 1) return { error: 'Unable to record the event.' };
  } catch { return { error: 'Unable to record the event.' }; }
  revalidatePath('/workspace/operations');
  revalidatePath('/workspace/today');
  return { message: 'Event recorded. Only receipts and portal confirmations count as confirmed.' };
}
