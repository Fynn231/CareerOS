// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { loadDiscoveryFeed, fetchSelectedJob } from '@/lib/job-discovery-server';
const raw = {id:123,title:'Engineer',location:{name:'Remote'},absolute_url:'https://boards.greenhouse.io/figma/jobs/123'};
it('fetches only a fixed public endpoint without credentials or redirects and reports check time', async () => {
 const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({jobs:[raw],meta:{total:1}})));
 const result=await loadDiscoveryFeed('greenhouse:figma',{fetcher,now:()=>new Date('2026-10-22T20:00:00Z')});
 expect(fetcher.mock.calls[0][0]).toBe('https://boards-api.greenhouse.io/v1/boards/figma/jobs');
 expect(fetcher.mock.calls[0][1]).toMatchObject({credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}});
 expect(result).toMatchObject({jobs:[{id:'123'}],checkedAt:'2026-10-22T20:00:00.000Z',partial:false});
 for(const [source,id] of [['https://evil.test','123'],['greenhouse:figma','123\n'],['lever:spotify','../../etc']]) {
  await expect(fetchSelectedJob(source,id,{fetcher})).rejects.toThrow('Invalid discovery identity.');
 }
 expect(fetcher).toHaveBeenCalledTimes(1);
});
it('distinguishes provider failure, malformed response, verified empty, filtering and incomplete results', async () => {
 const load=(body:unknown)=>loadDiscoveryFeed('greenhouse:figma',{fetcher:vi.fn().mockResolvedValue(new Response(JSON.stringify(body)))});
 expect(await load({jobs:[],meta:{total:0}})).toMatchObject({jobs:[],partial:false});
 expect(await load({jobs:[{...raw,title:'Sales Director'}],meta:{total:1}})).toMatchObject({jobs:[],excluded:1,partial:false});
 expect(await load({jobs:[raw,{}],meta:{total:2}})).toMatchObject({partial:true,invalid:1});
 expect(await load({jobs:[raw],meta:{total:4}})).toMatchObject({partial:true});
 expect(await load({jobs:Array.from({length:1002},()=>raw),meta:{total:1002}})).toMatchObject({partial:true});
 for(const body of [{},null,{jobs:'no'},{jobs:[],meta:{total:'bad'}}]) expect(await load(body)).toHaveProperty('error','Unable to load this provider. Retry later.');
 for(const response of [new Response('redirect',{status:302}),new Response('private error',{status:500}),new Response('not json'),new Response('x'.repeat(4_000_001)),new Response('{}',{headers:{'content-length':'5000000'}})]) {
  expect(await loadDiscoveryFeed('greenhouse:figma',{fetcher:vi.fn().mockResolvedValue(response)})).toHaveProperty('error','Unable to load this provider. Retry later.');
 }
});
it('caps streaming bytes even without content-length and times out stalled bodies', async () => {
 let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(2_000_001));c.enqueue(new Uint8Array(2_000_001));},cancel(){cancelled=true;}});
 expect(await loadDiscoveryFeed('greenhouse:figma',{fetcher:vi.fn().mockResolvedValue(new Response(body))})).toHaveProperty('error');
 expect(cancelled).toBe(true);
 vi.useFakeTimers();
 try {
  const stalled=new ReadableStream({start(){},cancel(){}});
  const promise=loadDiscoveryFeed('greenhouse:figma',{fetcher:vi.fn().mockResolvedValue(new Response(stalled))});
  await vi.advanceTimersByTimeAsync(10_001);
  expect(await promise).toHaveProperty('error');
 } finally {vi.useRealTimers();}
});
it('freshly refetches exact identity and refuses missing or mismatched jobs', async () => {
 const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(raw))).mockResolvedValueOnce(new Response('',{status:404})).mockResolvedValueOnce(new Response(JSON.stringify({...raw,id:456})));
 expect(await fetchSelectedJob('greenhouse:figma','123',{fetcher})).toMatchObject({id:'123'});
 expect(fetcher.mock.calls[0][0]).toBe('https://boards-api.greenhouse.io/v1/boards/figma/jobs/123');
 await expect(fetchSelectedJob('greenhouse:figma','123',{fetcher})).rejects.toThrow('This job is no longer listed or cannot be verified.');
 await expect(fetchSelectedJob('greenhouse:figma','123',{fetcher})).rejects.toThrow('This job is no longer listed or cannot be verified.');
});
it('validates a required exact job ID before network and flags absent completeness metadata',async()=>{
 const fetcher=vi.fn().mockResolvedValue(new Response('{}'));
 for(const id of [undefined,null,'',123]) await expect(fetchSelectedJob('greenhouse:figma',id,{fetcher})).rejects.toThrow('Invalid discovery identity.');
 expect(fetcher).not.toHaveBeenCalled();
 const result=await loadDiscoveryFeed('greenhouse:figma',{fetcher:vi.fn().mockResolvedValue(new Response(JSON.stringify({jobs:[raw]})))});
 expect(result.partial).toBe(true);
});
it('uses the literal Lever board and exact UUID endpoint, ignoring HTML and timestamps not in the schema',async()=>{
 const id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 const lever={id,text:'Designer',hostedUrl:`https://jobs.lever.co/spotify/${id}`,categories:{location:'London'}};
 const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify([lever]))).mockResolvedValueOnce(new Response(JSON.stringify(lever)));
 expect(await loadDiscoveryFeed('lever:spotify',{fetcher})).toMatchObject({jobs:[{id}],partial:false});
 expect(await fetchSelectedJob('lever:spotify',id,{fetcher})).toMatchObject({id});
 expect(fetcher.mock.calls.map(call=>call[0])).toEqual(['https://api.lever.co/v0/postings/spotify?mode=json&limit=1001','https://api.lever.co/v0/postings/spotify/'+id+'?mode=json']);
});
it('omits repeated provider identities rather than rendering duplicate action cards',async()=>{
 const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({jobs:[raw,raw],meta:{total:2}})));
 expect(await loadDiscoveryFeed('greenhouse:figma',{fetcher})).toMatchObject({jobs:[{id:'123'}],invalid:1,partial:true});
});

it('interleaves source-qualified matches from parsed provider responses without leaking search terms', async()=>{
 const {builtInBoards} = await import('@/lib/job-discovery');
 const {searchBoards} = await import('@/app/workspace/discover/search-boards');
 const gh=(board:string,id:number,title:string)=>({id,title,location:{name:'Seattle, WA'},absolute_url:'https://boards.greenhouse.io/'+board+'/jobs/'+id});
 const leverId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 const fetcher=vi.fn()
  .mockResolvedValueOnce(Response.json({jobs:[gh('cloudflare',1,'Data Analyst'),gh('cloudflare',2,'Product Analyst'),gh('cloudflare',3,'Staff Data Analyst')],meta:{total:3}}))
  .mockResolvedValueOnce(Response.json({jobs:[gh('figma',1,'Analyst, Product'),gh('figma',2,'Data Scientist')],meta:{total:2}}))
  .mockResolvedValueOnce(Response.json([{id:leverId,text:'Data Analyst',categories:{location:'US Remote'},hostedUrl:'https://jobs.lever.co/spotify/'+leverId}]));
 vi.stubGlobal('fetch',fetcher);
 try {
  const {feed}=await searchBoards(builtInBoards,'data analyst | product analyst','Seattle | Remote',true);
  expect(fetcher.mock.calls.map(([url])=>url)).toEqual([
   'https://boards-api.greenhouse.io/v1/boards/cloudflare/jobs',
   'https://boards-api.greenhouse.io/v1/boards/figma/jobs',
   'https://api.lever.co/v0/postings/spotify?mode=json&limit=1001'
  ]);
  expect(feed.jobs.map(job=>[job.company,job.id])).toEqual([['Cloudflare','1'],['Figma','1'],['Spotify',leverId],['Cloudflare','2']]);
  expect(feed.partial).toBe(false);
 } finally {vi.unstubAllGlobals();}
});
