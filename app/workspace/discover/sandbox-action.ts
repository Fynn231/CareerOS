'use server';

import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { sandboxEnabled } from '@/lib/supabase/sandbox.mjs';
import { newYorkDate } from '@/lib/followups';
import { isStrictUuid } from '@/lib/today-queue';
import { sandboxJobs } from './sandbox-jobs';

export type SandboxSave = { id?: string; error?: string };

export async function planSandboxJob(_: SandboxSave, form: FormData): Promise<SandboxSave> {
  if (!sandboxEnabled() || !getSupabasePublicConfig()) return { error: 'Sandbox unavailable.' };
  try { await assertSameOrigin(); } catch { return { error: 'Invalid request origin.' }; }
  const ids = form.getAll('requisition');
  const job = sandboxJobs.find(item => item.requisition === ids[0]);
  if (!job || ids.length !== 1) return { error: 'Choose a fictional listing.' };

  const unknown = { error: 'Save could not be confirmed. Check the tracker before retrying.' };
  try {
    const { user, client, error } = await getVerifiedUser();
    if (error || !user || !client) return { error: 'You must be signed in.' };
    const result = await client.from('applications').insert({
      company: job.company, role: job.role, description: job.description,
      owner_id: user.id, stage: 'saved', requisition_id: job.requisition,
      planned_application_date: newYorkDate(new Date()),
    }).select('id');
    if (result.error?.code === '23505') return { error: 'Already saved. Open the tracker to review it.' };
    if (result.error || result.data?.length !== 1 || !isStrictUuid(result.data[0].id)) return unknown;
    revalidatePath('/workspace');
    revalidatePath('/workspace/today');
    return { id: result.data[0].id };
  } catch { return unknown; }
}
