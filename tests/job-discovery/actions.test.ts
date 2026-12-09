import { beforeEach, expect, it, vi } from 'vitest';
import { saveDiscoveryAction } from '@/app/workspace/discover/actions';
import { getVerifiedUser } from '@/lib/supabase/server';
import { assertSameOrigin } from '@/lib/security/same-origin';
import { fetchSelectedJob } from '@/lib/job-discovery-server';
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:vi.fn()}));
vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:vi.fn()}));
vi.mock('@/lib/job-discovery-server',()=>({fetchSelectedJob:vi.fn()}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
const owner='11111111-1111-4111-8111-111111111111';
const id='22222222-2222-4222-8222-222222222222';
const job={source:'greenhouse:figma' as const,id:'123',company:'Figma',title:'Engineer',location:'NY',url:'https://boards.greenhouse.io/figma/jobs/123',updatedAt:null,publishedAt:null};
type Row=Record<string,unknown>;
type CountOverride = { value: unknown } | undefined;
let rows:Row[],writes:Row[],failCode:string|undefined, race:boolean, badReadback:string|undefined, from:ReturnType<typeof vi.fn>, serverCap:number, omitCount:boolean, countOverride: CountOverride;
function fakeClient(){
 from=vi.fn(()=>{
  let op='select',payload:Row={},limit=Infinity,targetRead=false,exact=false;const filters:((r:Row)=>boolean)[]=[];
  const q={select:(_columns:string,options?:{count:'exact'}|{count:number})=>{exact=typeof options?.count==='string'&&options.count==='exact';return q;},eq:(k:string,v:unknown)=>{if(k==='id')targetRead=true;filters.push(r=>r[k]===v);return q;},is:(k:string,v:unknown)=>{filters.push(r=>r[k]===v);return q;},not:()=>q,limit:(n:number)=>{limit=n;return q;},insert:(v:Row)=>{op='insert';payload=v;return q;},update:(v:Row)=>{op='update';payload=v;return q;},then:(resolve:(v:unknown)=>unknown)=>{
  if(failCode)return Promise.resolve({data:null,error:{code:failCode}}).then(resolve);
  if(op==='insert'){
   if(race){race=false;rows.push({...payload,id,role:'User-edited role',notes:'keep'});return Promise.resolve({data:null,error:{code:'23505'}}).then(resolve);}
   const row={...payload,id}; rows.push(row);writes.push(payload);return Promise.resolve({data:[row],error:null}).then(resolve);
  }
  const filtered=rows.filter(r=>filters.every(f=>f(r)));
  const matched=filtered.slice(0,Math.min(limit,serverCap));
  if(op==='update'){for(const row of matched)Object.assign(row,payload);writes.push(payload);}
  const data=targetRead&&badReadback==='missing'?[]:matched.map(r=>({...r,...(targetRead&&badReadback==='wrong'?{id:'33333330-3333-4333-8333-333333333333'}:{}),...(targetRead&&badReadback==='foreign'?{owner_id:'other'}:{})}));
  return Promise.resolve({data,error:null,...(exact&&!omitCount?{count:countOverride ? countOverride.value : filtered.length}:{})}).then(resolve);
  }};return q;
 });return {from};
}
function form(intent='save') {const f=new FormData();f.set('source',job.source);f.set('jobId',job.id);f.set('intent',intent);return f;}
beforeEach(()=>{vi.resetAllMocks();rows=[];writes=[];failCode=undefined;race=false;badReadback=undefined;serverCap=Infinity;omitCount=false;countOverride=undefined;vi.mocked(assertSameOrigin).mockResolvedValue(undefined);vi.mocked(fetchSelectedJob).mockResolvedValue(job);vi.mocked(getVerifiedUser).mockResolvedValue({user:{id:owner} as never,client:fakeClient() as never,error:null});});
it('saves freshly refetched fields as saved, never applied, ignoring malicious posted metadata',async()=>{
 const f=form();for(const key of ['company','title','url','stage','applied_date','owner_id','checkedAt'])f.set(key,'attacker');
 const result=await saveDiscoveryAction({},f);
 expect(result).toMatchObject({id,message:'Job saved. No application was submitted.',prepareHref:`/workspace/prepare?application=${id}`,todayHref:'/workspace/today',workspaceHref:'/workspace'});
 expect(fetchSelectedJob).toHaveBeenCalledWith(job.source,job.id);
 expect(writes).toEqual([{owner_id:owner,company:'Figma',role:'Engineer',posting_url:job.url,stage:'saved',applied_date:null,planned_application_date:null,discovery_source:job.source,discovery_job_id:job.id}]);
 expect(rows).toHaveLength(1);
});
export {rows,writes,form,job,owner,id};
async function expectRejectedManualScan(value: unknown) {
 for (const scenario of ['insert','reuse','update']) {
  rows=[];writes=[];from.mockClear();countOverride={value};
  if(scenario!=='insert')rows.push({id,owner_id:owner,role:'Manual',stage:'saved',applied_date:null,planned_application_date:null,discovery_source:null,discovery_job_id:null,posting_url:job.url});
  const before=structuredClone(rows);
  expect(await saveDiscoveryAction({},form(scenario==='update'?'today':'save'))).toEqual({error:'Unable to save this job. Retry later.'});
  expect(writes).toEqual([]);expect(rows).toEqual(before);
  // Identity lookup and manual scan only: no insert, update or acknowledgement readback.
  expect(from).toHaveBeenCalledTimes(2);
 }
}
it.each(['0',false,{},null])('rejects non-number manual count %j before insert, reuse or update',async value=>{
 await expectRejectedManualScan(value);
});
it('rejects negative manual counts before insert, reuse or update',async()=>{
 await expectRejectedManualScan(-1);
});
it('refuses duplicate checking when a server row cap hides a matching manual record',async()=>{
 serverCap=1000;
 for(let index=0;index<1001;index++)rows.push({id:`00000000-0000-4000-8000-${index.toString(16).padStart(12,'0')}`,owner_id:owner,role:'Manual',stage:'saved',applied_date:null,planned_application_date:null,discovery_source:null,discovery_job_id:null,posting_url:index===1000?job.url:`https://example.invalid/manual/${index}`});
 expect(await saveDiscoveryAction({},form())).toEqual({error:'Too many manual records to safely check for duplicates. Review this posting in the workspace.'});
 expect(writes).toEqual([]);
});
it('refuses a manual scan without a downloadable exact count before inserting',async()=>{
 omitCount=true;
 countOverride={value:1000};
 expect(await saveDiscoveryAction({},form())).toEqual({error:'Unable to save this job. Retry later.'});
 expect(writes).toEqual([]);expect(rows).toEqual([]);
});
it('refuses a manual scan when the exact count exceeds returned rows',async()=>{
 omitCount=false;
 countOverride={value:5};
 rows.push({id:'11111111-1111-4111-8111-111111111111',owner_id:owner,role:'Manual',stage:'saved',applied_date:null,planned_application_date:null,discovery_source:null,discovery_job_id:null,posting_url:'https://example.invalid/manual/1'});
 rows.push({id:'22222222-2222-4222-8222-222222222222',owner_id:owner,role:'Manual',stage:'saved',applied_date:null,planned_application_date:null,discovery_source:null,discovery_job_id:null,posting_url:'https://example.invalid/manual/2'});
 expect(await saveDiscoveryAction({},form())).toEqual({error:'Unable to save this job. Retry later.'});
 expect(writes).toEqual([]);
});
it('repeated saves reuse exact owned source identity without overwriting edits or non-saved stages',async()=>{
 await saveDiscoveryAction({},form());
 Object.assign(rows[0],{role:'Edited',stage:'applied',applied_date:'2026-10-01',planned_application_date:'2026-10-03'});
 const before=structuredClone(rows);
 expect(await saveDiscoveryAction({},form())).toMatchObject({id,message:'Already tracked. Existing status and dates are unchanged.'});
 expect(rows).toEqual(before);expect(writes).toHaveLength(1);
});
it('handles a concurrent source insert without upsert or overwriting the winning record',async()=>{
 race=true;
 expect(await saveDiscoveryAction({},form())).toMatchObject({id});
 expect(rows).toHaveLength(1);expect(rows[0].role).toBe('User-edited role');expect(writes).toEqual([]);
});
it('conservatively reuses one canonical manual posting but refuses ambiguous manual duplicates',async()=>{
 const manual={id,owner_id:owner,role:'Manual',stage:'interview',applied_date:'2026-10-01',planned_application_date:null,discovery_source:null,discovery_job_id:null,posting_url:job.url+'?gh_jid=123'};
 rows.push({...manual});
 expect(await saveDiscoveryAction({},form())).toMatchObject({id,message:'Already tracked. Existing status and dates are unchanged.'});
 expect(rows).toEqual([manual]);expect(writes).toEqual([]);
 rows.push({...manual,id:'33333333-3333-4333-8333-333333333333'});
 expect(await saveDiscoveryAction({},form())).toEqual({error:'Multiple saved records match this posting. Review them in the workspace before saving.'});
 expect(writes).toEqual([]);
});
it('never reuses another owner record and fails closed if identity migration is missing',async()=>{
 rows.push({id:'33333333-3333-4333-8333-333333333333',owner_id:'other',discovery_source:job.source,discovery_job_id:job.id,posting_url:job.url});
 expect(await saveDiscoveryAction({},form())).toMatchObject({id});
 expect(rows).toHaveLength(2);
 failCode='42703';
 expect(await saveDiscoveryAction({},form())).toEqual({error:'Saving is unavailable until the local discovery identity migration is applied to this database.'});
});
it('rejects invalid identities, duplicate fields, origin and auth before network or writes',async()=>{
 for(const value of ['123\n',' 123','../123']){const f=form();f.set('jobId',value);expect(await saveDiscoveryAction({},f)).toEqual({error:'Choose a valid job and an explicit Save or Add to Today action.'});}
 const dup=form();dup.append('source',job.source);expect(await saveDiscoveryAction({},dup)).toHaveProperty('error');
 expect(fetchSelectedJob).not.toHaveBeenCalled();expect(from).not.toHaveBeenCalled();
 vi.mocked(assertSameOrigin).mockRejectedValueOnce(new Error());expect(await saveDiscoveryAction({},form())).toEqual({error:'Invalid request origin.'});expect(getVerifiedUser).not.toHaveBeenCalled();
 vi.mocked(getVerifiedUser).mockResolvedValueOnce({user:null,client:null,error:new Error()});expect(await saveDiscoveryAction({},form())).toEqual({error:'You must be signed in.'});
 vi.mocked(getVerifiedUser).mockRejectedValueOnce(new Error());expect(await saveDiscoveryAction({},form())).toEqual({error:'You must be signed in.'});
 expect(fetchSelectedJob).not.toHaveBeenCalled();
});
it('surfaces exact fixed source errors and never exposes provider or database detail',async()=>{
 vi.mocked(fetchSelectedJob).mockRejectedValueOnce(new Error('This job is no longer listed or cannot be verified.'));
 expect(await saveDiscoveryAction({},form())).toEqual({error:'This job is no longer listed or cannot be verified.'});expect(writes).toEqual([]);
 failCode='42501';expect(await saveDiscoveryAction({},form())).toEqual({error:'Unable to save this job. Retry later.'});
});
it('Add to Today computes New York date on the server and updates only the saved role plan',async()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-10-23T02:00:00Z'));
 try {
  const f=form('today');f.set('date','2099-01-01');
  expect(await saveDiscoveryAction({},f)).toMatchObject({id,message:'Added to Today for 2026-10-22 (America/New_York). No application was submitted.'});
  expect(rows[0]).toMatchObject({planned_application_date:'2026-10-22',stage:'saved',applied_date:null});
  Object.assign(rows[0],{role:'Edited',planned_application_date:'2026-11-01'});
  expect(await saveDiscoveryAction({},form('save'))).toMatchObject({id});
  expect(rows[0].planned_application_date).toBe('2026-11-01');
  expect(await saveDiscoveryAction({},form('today'))).toHaveProperty('id',id);
  expect(writes.at(-1)).toEqual({planned_application_date:'2026-10-22'});
  Object.assign(rows[0],{stage:'applied',applied_date:'2026-10-01',planned_application_date:'2026-10-02'});
  const before=structuredClone(rows),count=writes.length;
  expect(await saveDiscoveryAction({},form('today'))).toMatchObject({id,message:'Already tracked. Existing status and dates are unchanged.'});
  expect(rows).toEqual(before);expect(writes).toHaveLength(count);
 } finally {vi.useRealTimers();}
});
it('requires exact owned target readback after a write before acknowledging success',async()=>{
 for(const mode of ['wrong','missing','foreign']) {
  rows=[];writes=[];badReadback=mode;
  expect(await saveDiscoveryAction({},form())).toEqual({error:'Unable to save this job. Retry later.'});
 }
});
