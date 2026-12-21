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
    if (!plan.applications.length && !plan.events.length) {
      return { message: plan.preview.summary.notApplied
        ? 'No new records or events. Status, track or URL differences are not applied to existing applications; change them in the workspace.'
        : 'Everything in this list is already saved. Nothing changed.' };
    }

    const { data, error: writeError } = await client.rpc('import_application_records', {
      app_rows: plan.applications, event_rows: plan.events,
    });
    // A response can be lost after commit. Never delete records or promise a rollback on a transport error.
    if (writeError || data?.applications !== plan.applications.length || data?.events !== plan.events.length) {
      return { error: 'The import was not confirmed. Check Operations before trying again.' };
    }
    revalidatePath('/workspace', 'layout');
    const skipped = plan.preview.summary.notApplied;
    return { message: `Saved ${plan.applications.length} new application(s) and ${plan.events.length} event(s).${skipped ? ` ${skipped} row(s) had a different status, track or URL that was not applied to existing records.` : ''}` };
  } catch {
    return { error: 'The import was not confirmed. Check Operations before trying again.' };
  }
}
