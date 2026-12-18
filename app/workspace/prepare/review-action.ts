"use server";
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { ownedDocument } from '@/lib/resume-library-server';
import { isUuid, RESUME_BUCKET, validateFileIdentity } from '@/lib/resume-library';
import { singleValue } from '@/lib/preparation-review';

export type ReviewState = {message?:string; error?:string};

export async function reviewPdf(_:ReviewState, form:FormData):Promise<ReviewState> {
  const retry = {error:'Could not confirm this review. Reload and check the selected file and history.'};
  const application = singleValue(form,'application');
  const document = singleValue(form,'document');
  const revision = singleValue(form,'revision');
  if (!isUuid(application) || !isUuid(document) || !/^[1-9]\d{0,9}$/.test(revision) ||
      ['layout','facts','text'].some(key=>singleValue(form,key)!=='checked')) {
    return {error:'Review the PDF, extracted text and factual accuracy before approving.'};
  }
  try {
    await assertSameOrigin();
    const {user,client,error} = await getVerifiedUser();
    if (!client || error || !user) return retry;
    const row = await ownedDocument(client,user.id,document);
    if (!row || row.mime_type!=='application/pdf' || row.sha256!==singleValue(form,'digest')) return retry;
    const {data,error:failed} = await client.storage.from(RESUME_BUCKET).download(row.object_path);
    if (failed || data?.size!==row.size_bytes) return retry;
    const bytes=new Uint8Array(await data.arrayBuffer());
    validateFileIdentity(row.original_filename,row.mime_type,bytes,bytes.length);
    const digest=createHash('sha256').update(bytes).digest('hex');
    if (digest!==row.sha256) return retry;
    const saved=await client.from('resume_reviews').insert({
      application_id:application,document_id:document,digest,revision:Number(revision),
    }).select('revision,document_id,digest').maybeSingle();
    if (saved.error || saved.data?.revision!==Number(revision) ||
      saved.data.document_id!==document || saved.data.digest!==digest) return retry;
  } catch { return retry; }
  revalidatePath('/workspace/prepare');
  return {message:'PDF version approved for this job. Your original file is unchanged.'};
}
