import type { SupabaseClient } from '@supabase/supabase-js';
import { canonicalPostingUrl, SOURCES, type SourceKey } from './job-discovery';
import { isStrictUuid, safePostingUrl } from './today-queue';
import type { QualificationJob } from './job-relevance';
export type QualificationApplication = {id:string;company:string;role:string;stage:string;posting_url:string|null;description?:string|null};
export function identifyQualificationSource(url:unknown):{source:SourceKey;jobId:string;url:string}|null {
 if(typeof url!=='string')return null;
 // An official URL is only an identity hint; its contents are freshly fetched
 // through the fixed-host server adapter before any quote can be backed.
 for(const config of SOURCES){
  const prefix=config.provider==='Greenhouse'?`https://boards.greenhouse.io/${config.board}/jobs/`:`https://jobs.lever.co/${config.board}/`;
  const alternate=`https://job-boards.greenhouse.io/${config.board}/jobs/`;
  const base=url.startsWith(prefix)?prefix:config.provider==='Greenhouse'&&url.startsWith(alternate)?alternate:null;
  if(!base)continue;
  const jobId=url.slice(base.length).split('?')[0];
  const canonical=canonicalPostingUrl(config.key,jobId,url);
  if(canonical)return {source:config.key,jobId,url:canonical};
 }
 return null;
}
export function qualificationJob(application:QualificationApplication):QualificationJob {
 const identity=identifyQualificationSource(application.posting_url);
 return {source:identity?.source??null,jobId:identity?.jobId??null,url:identity?.url??safePostingUrl(application.posting_url),title:application.role};
}
export async function loadQualificationJob(client:SupabaseClient,owner:string,id:unknown):Promise<{status:'invalid'|'missing'|'unavailable'}|{status:'available';application:QualificationApplication}> {
 if(!isStrictUuid(id)||!isStrictUuid(owner))return {status:'invalid'};
 try {
  const {data,error}=await client.from('applications').select('id,owner_id,company,role,posting_url,stage,description').eq('owner_id',owner).eq('id',id).maybeSingle();
  if(error) return {status:'unavailable'};
  if(data===null)return {status:'missing'};
  if(!data||data.id!==id||data.owner_id!==owner||typeof data.company!=='string'||data.company.length>300||typeof data.role!=='string'||data.role.length>300||typeof data.stage!=='string'||!(data.posting_url===null||typeof data.posting_url==='string'))return {status:'unavailable'};
  return {status:'available',application:{id:data.id,company:data.company,role:data.role,stage:data.stage,description:typeof data.description==='string' && data.description.length<=20000 ? data.description : null,posting_url:safePostingUrl(data.posting_url)}};
 } catch {return {status:'unavailable'};}
}
