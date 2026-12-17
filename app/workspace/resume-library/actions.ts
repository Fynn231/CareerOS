"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadLibrary, ownedDocument } from '@/lib/resume-library-server';
import { isUuid } from '@/lib/resume-library';
import { parseSkillTags } from '@/lib/skill-tags';
export async function saveResumeSelection(form:FormData):Promise<{error?:string;message?:string}> {
 try {await assertSameOrigin();}catch{return {error:'Invalid request origin.'};}
 const applicationId=form.get('applicationId'),documentId=form.get('documentId');
 if(form.getAll('applicationId').length!==1||form.getAll('documentId').length!==1||[...form.keys()].some(k=>!['applicationId','documentId'].includes(k))||!isUuid(applicationId)||typeof documentId!=='string'||(documentId!==''&&!isUuid(documentId))) return {error:'Invalid selection.'};
 try {
  const {user,client,error}=await getVerifiedUser();
  if(error||!user||!client) return {error:'You must be signed in.'};
  if(!(await loadLibrary(client,user.id)).available) return {error:'Resume Library is unavailable. Selection was not changed.'};
  const application=await client.from('applications').select('id').eq('id',applicationId).eq('owner_id',user.id).maybeSingle();
  if(application.error||application.data?.id!==applicationId) return {error:'Selected application was not found.'};
  if(documentId&&!(await ownedDocument(client,user.id,documentId))) return {error:'Selected resume was not found.'};
  const result=documentId
   ? await client.from('application_resume_selections').upsert({application_id:applicationId,owner_id:user.id,resume_document_id:documentId},{onConflict:'application_id'}).select('application_id,resume_document_id')
   : await client.from('application_resume_selections').delete().eq('application_id',applicationId).eq('owner_id',user.id).select('application_id');
  if(result.error||result.data?.length!==1||result.data[0]?.application_id!==applicationId) return {error:'Selection change was not confirmed. Reload before retrying.'};
  const check=await client.from('application_resume_selections').select('application_id,resume_document_id').eq('application_id',applicationId).eq('owner_id',user.id).maybeSingle();
  if(check.error||(documentId?check.data?.resume_document_id!==documentId:check.data!==null)) return {error:'Selection readback was not confirmed. Reload before retrying.'};
 }catch{return {error:'Selection change was not confirmed. Reload before retrying.'};}
 revalidatePath('/workspace/prepare');
 revalidatePath('/workspace/operations');
 revalidatePath('/workspace/today');
 return {message:'Preparation resume selection saved. Application status unchanged.'};
}

/** Saves owner-entered skill tags on one résumé version. The file, name, label and hash never change. */
export async function saveSkillTags(form:FormData):Promise<{error?:string;message?:string}> {
 try {await assertSameOrigin();}catch{return {error:'Invalid request origin.'};}
 const documentId=form.get('documentId'),text=form.get('tags');
 if(form.getAll('documentId').length!==1||form.getAll('tags').length!==1||!isUuid(documentId)||typeof text!=='string'||text.length>4000) return {error:'Invalid tags.'};
 const parsed=parseSkillTags(text);
 if(!parsed.ok) return {error:parsed.error};
 try {
  const {user,client,error}=await getVerifiedUser();
  if(error||!user||!client) return {error:'You must be signed in.'};
  if(!(await ownedDocument(client,user.id,documentId))) return {error:'That résumé version was not found.'};
  const result=await client.from('resume_documents').update({skill_tags:parsed.tags}).eq('id',documentId).eq('owner_id',user.id).select('id,skill_tags');
  if(result.error||result.data?.length!==1||result.data[0]?.id!==documentId||JSON.stringify(result.data[0]?.skill_tags)!==JSON.stringify(parsed.tags)) return {error:'Tags were not confirmed. Reload before retrying.'};
 }catch{return {error:'Tags were not confirmed. Reload before retrying.'};}
 revalidatePath('/workspace/resume-library');
 revalidatePath('/workspace/prepare');
 return {message:parsed.tags.length?`Saved ${parsed.tags.length} tag(s). The résumé file is unchanged.`:'Tags cleared. The résumé file is unchanged.'};
}
