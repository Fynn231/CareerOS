"use server";

import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { sandboxEnabled } from '@/lib/supabase/sandbox.mjs';
import { isUuid } from '@/lib/resume-library';
import { singleValue } from '@/lib/preparation-review';

export type Result = {error?:string; message?:string};

export async function changeSimulationGrant(_: Result, form:FormData):Promise<Result> {
  if (!sandboxEnabled() || !getSupabasePublicConfig()) return {error:'Local sandbox only.'};
  try { await assertSameOrigin(); } catch { return {error:'Invalid request origin.'}; }
  const action = singleValue(form,'action');
  const grant = singleValue(form,'grant');
  const minutes = Number(singleValue(form,'minutes'));
  const limit = Number(singleValue(form,'limit'));
  const scope:Record<string,string> = {};
  if (action === 'issue') {
    for (const entry of form.getAll('scope')) {
      const pair = String(entry).split('/');
      if (pair.length !== 2 || !isUuid(pair[0]) || !isUuid(pair[1]) || Object.hasOwn(scope,pair[0])) {
        return {error:'Check the selected jobs and documents.'};
      }
      scope[pair[0]] = pair[1];
    }
    if (singleValue(form,'consent') !== 'fake_submit' || ![5,15,30,60].includes(minutes) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > Object.keys(scope).length || Object.keys(scope).length > 50) {
      return {error:'Confirm the scope and choose a limit no higher than the number of selected jobs.'};
    }
  } else if (action !== 'revoke' || !isUuid(grant)) return {error:'Invalid action.'};
  try {
    const {user,client,error} = await getVerifiedUser();
    if (error || !user || !client || user.is_anonymous) return {error:'Sign in with your own account.'};
    const result = await client.rpc('simulation_decision',{
      p_action:action,p_grant:action==='issue'?null:grant,p_scope:scope,p_limit:limit,p_minutes:minutes,
      p_job:null,p_document:null,
    });
    if (result.error || result.data?.decision !== (action==='issue'?'issued':'revoked') ||
        !isUuid(result.data?.authorization_id) || (action==='revoke' && grant!==result.data.authorization_id)) throw Error();
  } catch { return {error:'Change not confirmed. Check the activity log before retrying.'}; }
  revalidatePath('/workspace/simulation');
  return {message:action==='issue'?'Simulation permission saved. No submission took place.':'Simulation permission revoked.'};
}
