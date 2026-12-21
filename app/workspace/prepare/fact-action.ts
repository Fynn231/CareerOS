"use server";

import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { singleValue } from '@/lib/preparation-review';
import { validFact, type Fact } from '@/lib/candidate-facts';

export async function saveFact(form: FormData): Promise<{ error?: string; message?: string }> {
  try { await assertSameOrigin(); } catch { return { error: 'Invalid request origin.' }; }
  const base = singleValue(form, 'revision');
  const row = {
    key: singleValue(form, 'key').trim().toLowerCase(),
    revision: Number(base) + 1,
    category: singleValue(form, 'category') as Fact['category'],
    provenance: singleValue(form, 'provenance') as Fact['provenance'],
    value: singleValue(form, 'value').trim(),
  };
  if (!/^\d+$/.test(base) || !validFact(row)) return { error: 'Check the fact name, value, type and source.' };
  try {
    const { client, user, error } = await getVerifiedUser();
    if (!client || !user || error) return { error: 'Sign in to save a fact.' };
    const saved = await client.from('candidate_facts').insert({ ...row, owner_id: user.id }).select('revision');
    if (saved.error?.code === '23505') return { error: 'This name or revision already exists. Reload and edit the latest version.' };
    if (saved.error || saved.data?.length !== 1 || saved.data[0].revision !== row.revision) throw Error();
  } catch { return { error: 'Save unconfirmed. Reload before retrying.' }; }
  for (const path of ['/workspace/prepare','/workspace/today','/workspace/operations','/workspace/simulation']) revalidatePath(path);
  return { message: 'Fact saved.' };
}
