"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadOperationsRecords } from '@/lib/operations-query';
import { parseImport } from '@/lib/application-import';
import { planImport } from '@/lib/import-plan';

export type CommitState = { error?: string; message?: string };

type Client = NonNullable<Awaited<ReturnType<typeof getVerifiedUser>>['client']>;

/** Deletes only applications created by this call, in chunks so the request URL stays small. */
async function removeCreated(client: Client, ownerId: string, ids: string[]): Promise<boolean> {
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    try {
      const result = await client.from('applications').delete().in('id', chunk).eq('owner_id', ownerId).select('id');
      if (result.error || result.data?.length !== chunk.length) return false;
    } catch { return false; }
  }
  return true;
}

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
    if (!plan.applications.length && !plan.events.length) {
      return { message: plan.preview.summary.notApplied
        ? 'No new records or events. Status, track or URL differences are not applied to existing applications; change them in the workspace.'
        : 'Everything in this list is already saved. Nothing changed.' };
    }

    if (plan.applications.length) {
      const inserted = await client.from('applications').insert(plan.applications).select('id');
      if (inserted.error || inserted.data?.length !== plan.applications.length) return { error: 'The applications were not saved. Reload and check before trying again.' };
    }
    if (plan.events.length) {
      let saved = false;
      try {
        const result = await client.from('application_events').insert(plan.events).select('id');
        saved = !result.error && result.data?.length === plan.events.length;
      } catch { saved = false; }
      if (!saved) {
        const ids = plan.applications.map(a => a.id);
        const created = new Set(ids);
        // A lost response can leave events on applications that already existed; the delete cannot reach those.
        const touchedExisting = plan.events.some(e => !created.has(e.application_id));
        const removed = await removeCreated(client, user.id, ids);
        if (!removed) return { error: 'The import failed partway. Some applications may have been saved without their events; check Operations before trying again.' };
        if (touchedExisting) return { error: `The events were not confirmed${ids.length ? ', and the new applications were removed again' : ''}. Check Operations for events on existing applications before trying again.` };
        return { error: 'The import failed, and the new applications were removed again. Nothing was saved.' };
      }
    }
    revalidatePath('/workspace', 'layout');
    const skipped = plan.preview.summary.notApplied;
    return { message: `Saved ${plan.applications.length} new application(s) and ${plan.events.length} event(s).${skipped ? ` ${skipped} row(s) had a different status, track or URL that was not applied to existing records.` : ''}` };
  } catch {
    return { error: 'The import was not confirmed. Check Operations before trying again.' };
  }
}
