import type { SupabaseClient } from '@supabase/supabase-js';
import { LIBRARY_UNAVAILABLE, MAX_DESCRIPTION_CHARS, RESUME_BUCKET, isUuid, validDocument, type LibraryResult, type PrepareApplication, type ResumeSelection } from './resume-library';
export const DOCUMENT_COLUMNS='id,owner_id,friendly_name,version_label,original_filename,mime_type,size_bytes,sha256,object_path,created_at,skill_tags';
export async function loadLibrary(client: SupabaseClient, owner: string): Promise<LibraryResult> {
 try {
  const result=await client.from('resume_documents').select(DOCUMENT_COLUMNS,{count:'exact'}).eq('owner_id',owner).order('created_at',{ascending:false});
  if(result.error || !Array.isArray(result.data) || !Number.isInteger(result.count) || result.count!==result.data.length || !result.data.every(row=>validDocument(row,owner))) throw Error();
  const bucket=await client.storage.from(RESUME_BUCKET).list(owner,{limit:1});
  if(bucket.error || !Array.isArray(bucket.data)) throw Error();
  // Check selection schema as well; no enabled controls with a partial migration.
  const selections=await client.from('application_resume_selections').select('application_id',{count:'exact',head:true}).eq('owner_id',owner);
  if(selections.error || !Number.isInteger(selections.count)) throw Error();
  return {documents:result.data,available:true,error:null};
 } catch { return {documents:null,available:false,error:LIBRARY_UNAVAILABLE}; }
}
export async function ownedDocument(client: SupabaseClient,owner:string,id:string) {
 if(!isUuid(id)||!isUuid(owner)) return null;
 const {data,error}=await client.from('resume_documents').select(DOCUMENT_COLUMNS).eq('id',id).eq('owner_id',owner).maybeSingle();
 return !error && validDocument(data,owner) ? data : null;
}
export async function loadPreparation(client: SupabaseClient,owner:string): Promise<{applications:PrepareApplication[];selections:ResumeSelection[];error:string|null}> {
 try {
  const [apps,selections]=await Promise.all([
   client.from('applications').select('id,company,role,posting_url,stage,description',{count:'exact'}).eq('owner_id',owner).order('created_at',{ascending:false}),
   client.from('application_resume_selections').select('application_id,resume_document_id',{count:'exact'}).eq('owner_id',owner),
  ]);
  if(apps.error||selections.error||!Array.isArray(apps.data)||!Array.isArray(selections.data)||apps.count!==apps.data.length||selections.count!==selections.data.length||!apps.data.every(row=>isUuid(row.id)&&typeof row.company==='string'&&typeof row.role==='string'&&typeof row.stage==='string'&&(row.posting_url===null||typeof row.posting_url==='string')&&(row.description===null||(typeof row.description==='string'&&[...row.description].length<=MAX_DESCRIPTION_CHARS)))||!selections.data.every(row=>isUuid(row.application_id)&&isUuid(row.resume_document_id))) throw Error();
  return {applications:apps.data,selections:selections.data,error:null};
 } catch {return {applications:[],selections:[],error:'Unable to load complete preparation options. Selection controls are disabled. Reload to retry.'};}
}
