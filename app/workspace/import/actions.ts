"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadOperationsRecords } from '@/lib/operations-query';
import { parseImport } from '@/lib/application-import';
import { planImport } from '@/lib/import-plan';

export type CommitState = { error?: string; message?: string };

/** Saves an import. The server parses and classifies the list again; the browser's preview is not trusted. */
export async function commitImportAction(text: string, format: 'csv' | 'json'): Promise<CommitState> {
  try { await assertSameOrigin(); } catch { return { error: 'Invalid request origin.' }; }
  if (typeof text !== 'string' || (format !== 'csv' && format !== 'json')) return { error: 'Invalid import.' };
  try {
    const { user, client, error } = await getVerifiedUser();
    if (error || !user || !client) return { error: 'You must be signed in.' };
    const parsed = parseImport(text, format);
    if (parsed.errors.length) return { error: parsed.errors[0].message };
    const current = await loadOperationsRecords(client, user.id);
    // Matching against a partial list could create duplicates.
    if (!current.available || !current.apps || !current.complete) return { error: 'Your existing records could not be fully loaded, so nothing was saved. Reload and try again.' };
    const plan = planImport(parsed.rows, current.apps, current.events, user.id);
    if (!plan.ok) return { error: plan.error };
    if (!plan.applications.length && !plan.events.length) return { message: 'Everything in this list is already saved. Nothing changed.' };

    if (plan.applications.length) {
      const inserted = await client.from('applications').insert(plan.applications).select('id');
      if (inserted.error || inserted.data?.length !== plan.applications.length) return { error: 'The applications were not saved. Reload and check before trying again.' };
    }
    if (plan.events.length) {
      const saved = await client.from('application_events').insert(plan.events).select('id');
      if (saved.error || saved.data?.length !== plan.events.length) {
        if (!plan.applications.length) return { error: 'The events were not saved. Reload and check before trying again.' };
        // Remove the applications just created, so a failed import does not leave half a record.
        const ids = plan.applications.map(a => a.id);
        const undone = await client.from('applications').delete().in('id', ids).eq('owner_id', user.id).select('id');
        return { error: !undone.error && undone.data?.length === ids.length
          ? 'The import failed, and the new applications were removed again. Nothing was saved.'
          : 'The import failed partway. Some applications may have been saved without their events; check Operations before trying again.' };
      }
    }
    revalidatePath('/workspace', 'layout');
    return { message: `Saved ${plan.applications.length} new application(s) and ${plan.events.length} event(s).` };
  } catch {
    return { error: 'The import was not confirmed. Check Operations before trying again.' };
  }
}
