"use server";

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getAppOrigin } from '@/lib/security/origin';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { sandboxEnabled,appOrigin,sandboxOrigin } from '@/lib/supabase/sandbox.mjs';
import { getVerifiedUser } from '@/lib/supabase/server';
import { isUuid,RESUME_BUCKET } from '@/lib/resume-library';
import { ownedDocument } from '@/lib/resume-library-server';
import { singleValue } from '@/lib/preparation-review';
import { parseLocalItem,runFictionalBatch,type LocalOutcome,type LocalItem } from '@/lib/fictional-batch';

export type PortalState={error?:string; outcomes?:LocalOutcome[]; message?:string};
const denied={error:'Use a signed-in local sandbox account and review the selected items.'};

async function session() {
  await assertSameOrigin();
  if (!sandboxEnabled() || getAppOrigin()!==appOrigin || getSupabasePublicConfig()?.url!==sandboxOrigin) throw Error();
  const {error,user,client}=await getVerifiedUser();
  if (!user?.id || user.is_anonymous!==false || !client || error) throw Error();
  return {client,owner:user.id};
}

function refresh() {
  for (const route of ['simulation','operations','prepare','today']) revalidatePath('/workspace/'+route);
  revalidatePath('/workspace');
}

export async function submitFictional(_:PortalState,form:FormData):Promise<PortalState> {
  const grant=singleValue(form,'grant');
  const items=form.getAll('item').map(parseLocalItem);
  if (!isUuid(grant) || singleValue(form,'review')!=='checked' || !items.length || items.length>50 ||
      !items.every((item):item is LocalItem=>item!==null)) return denied;
  const original=await session().catch(()=>null);
  if (!original) return denied;
  const outcomes=await runFictionalBatch(items,async item=>{
    const {client,owner}=await session();
    if (owner!==original.owner) throw Error();
    const doc=await ownedDocument(client,owner,item.document);
    let digest:string|null=null;
    if (doc && doc.mime_type==='application/pdf' && doc.sha256===item.digest) {
      const file=await client.storage.from(RESUME_BUCKET).download(doc.object_path);
      if (!file.error && file.data?.size===doc.size_bytes &&
          createHash('sha256').update(new Uint8Array(await file.data.arrayBuffer())).digest('hex')===item.digest) {
        digest=item.digest;
      }
    }
    // A missing fingerprint can only record a denial. SQL still checks the
    // permission and logs this item without consuming an attempt.
    const result=await client.rpc('sandbox_submit',{p_job:item.job,p_grant:grant,p_document:item.document,
      p_digest:digest,p_city_revision:item.cityRevision});
    if (result.error) throw Error();
    return result.data;
  });
  refresh();
  return {outcomes};
}

export async function captureFictional(_:PortalState,form:FormData):Promise<PortalState> {
  const id=singleValue(form,'receipt');
  if (!isUuid(id)) return denied;
  const context=await session().catch(()=>null);
  if (!context) return denied;
  try {
    const result=await context.client.rpc('sandbox_capture',{p_receipt:id});
    if (result.error || result.data!==id) throw Error();
  } catch {return {error:'Capture uncertain. Reload the receipt list. Do not submit again.'};}
  refresh();
  return {message:'Local receipt captured. Check confirmation and progress in Operations.'};
}
