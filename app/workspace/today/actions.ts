"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { isStrictUuid, readTodayIntent } from '@/lib/today-queue';
import { COMPLETABLE_KINDS } from '@/lib/application-records';
export type TodayFormState = {
    error?: string;
    message?: string;
};
export async function updateTodayIntentAction(_prev: TodayFormState, form: FormData): Promise<TodayFormState> {
    const input = readTodayIntent(form);
    if (!input)
        return { error: 'Choose a valid application and an explicit schedule or clear action. Dates must be real YYYY-MM-DD dates.' };
    try {
        await assertSameOrigin();
    }
    catch {
        return { error: 'Invalid request origin.' };
    }
    let verified: Awaited<ReturnType<typeof getVerifiedUser>>;
    try {
        verified = await getVerifiedUser();
    }
    catch {
        return { error: 'You must be signed in.' };
    }
    const { user, client, error } = verified;
    if (error || !user || !client)
        return { error: 'You must be signed in.' };
    try {
        const result = await client.from('applications').update({ planned_application_date: input.date }).eq('id', input.id).eq('owner_id', user.id).select('id');
        if (result.error || !Array.isArray(result.data) || result.data.length !== 1 || result.data[0]?.id !== input.id)
            return { error: 'Unable to update application plan.' };
    }
    catch {
        return { error: 'Unable to update application plan.' };
    }
    revalidatePath('/workspace/today');
    revalidatePath('/workspace');
    return { message: input.date ? `Application planned for ${input.date}. Status is unchanged.` : 'Application plan cleared. The application record and status are unchanged.' };
}

export type EventDoneState = { error?: string; message?: string };

/** Marks an interview, assessment or recruiter reply done, or reopens it. Only completed_at changes. */
export async function setEventDoneAction(_prev: EventDoneState, form: FormData): Promise<EventDoneState> {
  try { await assertSameOrigin(); } catch { return { error: 'Invalid request origin.' }; }
  const id = form.get('eventId');
  const done = form.get('done');
  if (!isStrictUuid(id) || (done !== 'yes' && done !== 'no')) return { error: 'Invalid request.' };
  try {
    const { user, client, error } = await getVerifiedUser();
    if (error || !user || !client) return { error: 'You must be signed in.' };
    const result = await client.from('application_events')
      .update({ completed_at: done === 'yes' ? new Date().toISOString() : null })
      .eq('id', id).eq('owner_id', user.id).in('kind', [...COMPLETABLE_KINDS]).select('id');
    if (result.error || !Array.isArray(result.data) || result.data.length !== 1) return { error: 'That item was not updated. Reload to check it.' };
  } catch { return { error: 'The update was not confirmed. Reload to check it.' }; }
  revalidatePath('/workspace/today');
  revalidatePath('/workspace/operations');
  return { message: done === 'yes' ? 'Marked done. You can reopen it under Recently done.' : 'Reopened.' };
}
