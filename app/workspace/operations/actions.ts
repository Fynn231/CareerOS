"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { readEventInput } from '@/lib/record-event-input';

/** `values` echoes the submitted text so a failed save does not wipe the form. */
export type RecordEventState = { error?: string; message?: string; values?: Record<string, string>; at?: number };

const FIELDS = ['applicationId', 'kind', 'deadlineAt', 'deadlineTz', 'resumeVersion', 'dedupeKey', 'issue', 'tried', 'saved', 'nextAction', 'group'];
const echo = (form: FormData): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const name of FIELDS) {
    const v = form.get(name);
    if (typeof v === 'string') out[name] = v.slice(0, 600);
  }
  return out;
};

export async function recordEventAction(_prev: RecordEventState, form: FormData): Promise<RecordEventState> {
  const values = echo(form);
  const fail = (error: string): RecordEventState => ({ error, values });
  try { await assertSameOrigin(); } catch { return fail('Invalid request origin.'); }
  let verified: Awaited<ReturnType<typeof getVerifiedUser>>;
  try { verified = await getVerifiedUser(); } catch { return fail('You must be signed in.'); }
  const { user, client, error } = verified;
  if (error || !user || !client) return fail('You must be signed in.');

  const input = readEventInput(form, user.id);
  if (!input.ok) return fail(input.error);
  try {
    const result = await client.from('application_events').insert(input.row).select('id');
    if (result.error) {
      if (result.error.code === '23505' && input.row.dedupe_key) {
        // The reference is unique per owner across all events. Only call it a repeat when it is the same event.
        const existing = await client.from('application_events').select('application_id, kind')
          .eq('owner_id', user.id).eq('dedupe_key', input.row.dedupe_key).limit(1);
        const row = Array.isArray(existing.data) ? existing.data[0] : null;
        if (!existing.error && row && row.application_id === input.row.application_id && row.kind === input.row.kind) {
          return { message: 'That event was already recorded. Nothing changed.' };
        }
        return fail('That reference is already used for a different event. Use a different reference.');
      }
      if (result.error.code === '23503') return fail('That application was not found.');
      return fail('Unable to record the event.');
    }
    if (!Array.isArray(result.data) || result.data.length !== 1) return fail('Unable to record the event.');
  } catch { return fail('Unable to record the event.'); }
  revalidatePath('/workspace/operations');
  revalidatePath('/workspace/operations/[id]', 'page');
  revalidatePath('/workspace/today');
  return { message: 'Event recorded. Only receipts and portal confirmations count as confirmed.', at: Date.now() };
}
