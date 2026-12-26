'use server';

import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { sandboxEnabled } from '@/lib/supabase/sandbox.mjs';
import { normalizeEmployer, normalizeTitle } from '@/lib/application-records';
import { isStrictUuid } from '@/lib/today-queue';
import { readDraft, postingLink } from '@/extension/job.mjs';

export type CaptureResult = {id?:string; error?:string; existing?:boolean; similar?:boolean};
const uncertain = {error:'Save unconfirmed. Check the tracker before trying again.'};

export async function saveCapture(expectedAccount:string, _:CaptureResult, form:FormData):Promise<CaptureResult> {
  if (!sandboxEnabled() || !getSupabasePublicConfig()) return {error:'Local sandbox unavailable.'};
  try { await assertSameOrigin(); } catch { return {error:'Invalid request origin.'}; }
  const {company,role,url} = readDraft(form);
  if (!company || !role || !url || form.get('url')!==url ||
      form.getAll('intent').length!==1 || form.get('intent')!=='save') {
    return {error:'Check the company, title and public HTTPS posting link. Remove any tracking or private details.'};
  }
  try {
    const {client,user,error} = await getVerifiedUser();
    if (!user || error || !client || user.id!==expectedAccount) return {error:'Sign in to the original account and reopen this job.'};
    const result = await client.from('applications')
      .select('id,company,role,posting_url,canonical_url',{count:'exact'}).eq('owner_id',user.id).limit(1001);
    if (result.error || !Array.isArray(result.data) || result.count!==result.data.length || result.count>1000) {
      return {error:'Could not check all your saved jobs. Review the tracker before saving.'};
    }
    const matches = result.data.filter(row=>[row.posting_url,row.canonical_url].some(value=>postingLink(value)===url));
    if (matches.length>1) return {error:'Several jobs use that link. Check them in the tracker.'};
    if (matches.length) {
      const row = matches[0];
      if (!isStrictUuid(row.id) || normalizeEmployer(company)!==normalizeEmployer(row.company) ||
        normalizeTitle(role)!==normalizeTitle(row.role)) return {error:'Another job uses this link. Check the listing and the tracker.'};
      return {id:row.id,existing:true};
    }
    if (result.data.some(row=>normalizeEmployer(row.company)===normalizeEmployer(company) &&
        normalizeTitle(row.role)===normalizeTitle(role)) &&
        (form.getAll('distinct').length!==1 || form.get('distinct')!=='yes')) {
      return {similar:true,error:'You already track this company and title. Check whether this is a separate opening.'};
    }
    const {data:row,error:saveError} = await client.rpc('sandbox_capture_job',{
      p_company:company,p_role:role,p_url:url,
    });
    if (saveError || !row || typeof row.existing!=='boolean' || !isStrictUuid(row.id) ||
        row.owner_id!==user.id || (!row.existing && row.stage!=='saved') || row.posting_url!==url) return uncertain;
    for (const path of ['/workspace','/workspace/prepare','/workspace/operations','/workspace/today']) revalidatePath(path);
    return {id:row.id,existing:row.existing};
  } catch {return uncertain;}
}
