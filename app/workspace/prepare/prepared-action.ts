"use server";

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { currentFacts } from '@/lib/candidate-facts';
import { loadPolicies } from '@/lib/operating-policy-server';
import { evaluatePolicy } from '@/lib/operating-policy';
import { reviewFields, reviewPreparation, singleValue } from '@/lib/preparation-review';
import { isUuid } from '@/lib/resume-library';

export type PreparedResult = { error?: string; message?: string };

/** Records "prepared" for a saved application with the résumé chosen in Prepare. Never submits anything. */
export async function markPrepared(form: FormData): Promise<PreparedResult> {
  const ids = form.getAll('applicationId');
  const id = ids.length === 1 && typeof ids[0] === 'string' ? ids[0] : '';
  if (!isUuid(id)) return { error: 'Choose a saved application.' };
  try { await assertSameOrigin(); } catch { return { error: 'Invalid request origin.' }; }
  try {
    const { user, client, error } = await getVerifiedUser();
    if (error || !user || !client) return { error: 'You must be signed in.' };

    const app = await client.from('applications').select('id, stage').eq('id', id).eq('owner_id', user.id).maybeSingle();
    if (app.error || !app.data) return { error: 'That application was not found.' };
    if (app.data.stage !== 'saved') return { error: 'Only a saved application can be marked ready. It is already past that stage.' };

    // The résumé is the one saved for this job, read here, never taken from the browser.
    const selection = await client.from('application_resume_selections').select('resume_document_id').eq('application_id', id).eq('owner_id', user.id).maybeSingle();
    if (selection.error) return { error: 'The saved résumé could not be read. Reload and try again.' };
    if (!selection.data?.resume_document_id) return { error: 'Save a résumé choice first, then mark this job ready.' };
    const doc = await client.from('resume_documents').select('id, friendly_name, version_label').eq('id', selection.data.resume_document_id).eq('owner_id', user.id).maybeSingle();
    if (doc.error || !doc.data) return { error: 'The saved résumé could not be read. Reload and try again.' };

    if (singleValue(form, 'documentId') !== doc.data.id) {
      return { error: 'Your saved résumé has changed. Reload and check the current version.' };
    }
    const snapshot = await loadPolicies(client, user.id);
    const policy = evaluatePolicy(snapshot, id, doc.data.id, new Date());
    const review = reviewPreparation(singleValue(form, 'fields'), singleValue(form, 'legal'), true, policy);
    if (!policy.allowed || !snapshot) return {error: policy.reason};
    if (!review.ready) return { error: 'Review before marking ready — ' + review.needsOwner.map(f => f.label).join(', ') };

    const keys = singleValue(form, 'keys');
    if (form.getAll('keys').length !== 1 || typeof form.get('keys') !== 'string' || keys.length > 500) {
      return { error: 'Review the required fields again.' };
    }
    if (keys.trim()) {
      const facts = snapshot.facts;
      const { check, versions } = reviewFields(keys, currentFacts(facts));
      if (!check.ready || versions !== singleValue(form, 'versions')) {
        return { error: 'A required field is missing, unconfirmed or changed. Review My facts.' };
      }
    }

    const label = [...`${doc.data.friendly_name} — ${doc.data.version_label}`].slice(0, 120).join('');
    // The latest "prepared" event is the record. Marking again is a no-op only when it already names this résumé,
    // so switching résumés and back records the current one instead of claiming nothing changed.
    const latest = await client.from('application_events').select('resume_document_id').eq('owner_id', user.id).eq('application_id', id)
      .eq('kind', 'prepared').order('occurred_at', { ascending: false }).limit(1);
    if (latest.error || !Array.isArray(latest.data)) return { error: 'Not marked ready. Reload and try again.' };
    if (latest.data[0]?.resume_document_id === doc.data.id) return { message: 'Already marked ready with this résumé. Nothing changed.' };
    const inserted = await client.from('application_events').insert({
      application_id: id, owner_id: user.id, kind: 'prepared', source: 'manual',
      dedupe_key: `prepared:${id}:${doc.data.id}:${randomUUID()}`, resume_document_id: doc.data.id, resume_version_label: label, detail: { policy: policy.checked },
    }).select('id');
    if (inserted.error || inserted.data?.length !== 1) return { error: 'Not marked ready. Reload and try again.' };
  } catch { return { error: 'The result could not be confirmed. Reload before retrying.' }; }
  for (const path of ['/workspace/prepare', '/workspace/operations', '/workspace/today']) revalidatePath(path);
  return { message: 'Marked ready to submit. Nothing was sent to any employer, and it does not count as confirmed.' };
}
