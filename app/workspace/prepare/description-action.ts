"use server";
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { MAX_DESCRIPTION_CHARS, isUuid } from '@/lib/resume-library';

/** Saves the posting description the owner pasted. Used only to suggest a résumé version. */
export async function saveJobDescription(form:FormData):Promise<{error?:string;message?:string}> {
 try {await assertSameOrigin();}catch{return {error:'Invalid request origin.'};}
 const applicationId=form.get('applicationId'),raw=form.get('description');
 if(form.getAll('applicationId').length!==1||form.getAll('description').length!==1||!isUuid(applicationId)||typeof raw!=='string') return {error:'Invalid description.'};
 const description=raw.replace(/\r\n/g,'\n').trim();
 if([...description].length>MAX_DESCRIPTION_CHARS) return {error:`Keep the description to ${MAX_DESCRIPTION_CHARS.toLocaleString('en-US')} characters or fewer.`};
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(description)) return {error:'The description contains invalid characters.'};
 try {
  const {user,client,error}=await getVerifiedUser();
  if(error||!user||!client) return {error:'You must be signed in.'};
  const value=description===''?null:description;
  const result=await client.from('applications').update({description:value}).eq('id',applicationId).eq('owner_id',user.id).select('id');
  if(result.error||result.data?.length!==1||result.data[0]?.id!==applicationId) return {error:'Description was not confirmed. Reload before retrying.'};
 }catch{return {error:'Description was not confirmed. Reload before retrying.'};}
 revalidatePath('/workspace/prepare');
 return {message:description?'Description saved. Application status unchanged.':'Description cleared. Application status unchanged.'};
}
