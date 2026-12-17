"use server";

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { isUuid } from '@/lib/resume-library';
import { singleValue } from '@/lib/preparation-review';
import { ruleNames } from '@/lib/operating-policy';

export async function saveInstruction(form: FormData): Promise<{error?: string; message?: string}> {
  try { await assertSameOrigin(); } catch { return { error:'Invalid request origin.' }; }
  const read = (name:string) => singleValue(form,name).trim();
  const app = read('scope');
  const id = read('rule');
  const version = Number(read('version')) + 1;
  const kind = read('kind');
  const instruction = read('instruction');
  const subject = kind === 'resume' ? read('documentId') :
    kind === 'field' || kind === 'credential' ? read('subject').toLowerCase() : '';
  if ((app !== 'all' && !isUuid(app)) || !Object.hasOwn(ruleNames,kind) ||
    !instruction || instruction.length > 300 || !Number.isSafeInteger(version) ||
    (id ? !isUuid(id) || version < 2 : version !== 1 || kind === 'disabled') ||
    (kind === 'resume' && !isUuid(subject)) ||
    (['field','credential'].includes(kind) && !/^[a-z][a-z0-9_-]{0,39}$/.test(subject))) {
    return {error:'Check the instruction, scope and required fact or résumé.'};
  }
  try {
    const {client,user,error} = await getVerifiedUser();
    if (error || !client || !user) return {error:'Sign in to manage instructions.'};
    if (kind === 'resume') {
      const doc = await client.from('resume_documents').select('id').eq('owner_id',user.id).eq('id',subject).maybeSingle();
      if (doc.error || !doc.data) return {error:'Choose one of your saved documents.'};
    }
    const saved = await client.from('operating_policy').insert({ owner_id:user.id, rule_id:id || randomUUID(),
      version, instruction, kind, subject, application_id: app === 'all' ? null : app }).select('version');
    if (saved.error || saved.data?.length !== 1 || saved.data[0].version !== version) throw Error();
  } catch { return {error:'Instruction not confirmed. Reload and check the latest version.'}; }
  revalidatePath('/workspace','layout');
  return {message:'Instruction saved.'};
}
