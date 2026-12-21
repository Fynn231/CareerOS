"use server";

import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { isUuid } from '@/lib/resume-library';
import { isValidFollowUpDate, newYorkDate } from '@/lib/followups';

type SubmissionResult = { error?: string; message?: string };

/** Records an explicit owner report; never submits to an employer. */
export async function confirmSubmission(form: FormData): Promise<SubmissionResult> {
  const single = (key: string): string => {
    const values = form.getAll(key);
    return values.length === 1 && typeof values[0] === 'string' ? values[0] : '';
  };
  const id = single('applicationId');
  const date = single('appliedDate');
  if (single('confirmed') !== 'yes') {
    return { error: 'Confirm that you submitted this application on the employer’s site.' };
  }
  if (!isUuid(id) || !isValidFollowUpDate(date) || date > newYorkDate(new Date())) {
    return { error: 'Choose a valid submission date, today or earlier.' };
  }
  try {
    await assertSameOrigin();
  } catch {
    return { error: 'Invalid request origin.' };
  }
  const { user, client, error } = await getVerifiedUser();
  if (error || !user || !client) return { error: 'You must be signed in.' };

  // A conditional update prevents stale tabs from regressing a later stage.
  const result = await client.from('applications')
    .update({ stage: 'applied', applied_date: date, reported_submission_date: date })
    .eq('id', id).eq('owner_id', user.id).eq('stage', 'saved').select('id');
  if (result.error || !result.data?.length) {
    return { error: 'Submission was not recorded. The application may have changed; reload the tracker before retrying.' };
  }
  for (const path of ['/workspace', '/workspace/today', '/workspace/prepare', '/workspace/operations']) revalidatePath(path);
  return { message: 'Submission recorded from your confirmation. Your tracker is updated; no employer receipt is inferred.' };
}
