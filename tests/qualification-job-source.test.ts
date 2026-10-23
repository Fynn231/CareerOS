// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { fetchQualificationJobText } from '@/lib/job-discovery-server';
import { identifyQualificationSource, loadQualificationJob } from '@/lib/qualification-job-source-server';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',owner='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const raw={id:123,title:'Engineer',absolute_url:'https://boards.greenhouse.io/figma/jobs/123',content:'&lt;p&gt;3 years &amp;amp; TypeScript.&lt;/p&gt;&lt;script&gt;fetch("secret")&lt;/script&gt;<img src="https://evil.test/tracker"><p>Salary &#36;80,000.</p>',updated_at:'2026-10-23T12:00:00Z'};
it('fetches full bounded text through fixed adapter with timestamp, never active employer HTML',async()=>{
 const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify(raw)));
 const result=await fetchQualificationJobText('greenhouse:figma','123',{fetcher,now:()=>new Date('2026-10-23T12:00:00Z')});
 expect(result).toMatchObject({status:'available',jobId:'123',retrievedAt:'2026-10-23T12:00:00.000Z',text:'3 years & TypeScript. Salary $80,000.'});
 expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][0]).toBe('https://boards-api.greenhouse.io/v1/boards/figma/jobs/123');expect(fetcher.mock.calls[0][1]).toMatchObject({credentials:'omit',redirect:'error',cache:'no-store'});expect(JSON.stringify(fetcher.mock.calls)).not.toMatch(/candidate|claim|secret/);
});
it('fails closed for missing, mismatched, too-long and unavailable text; invalid identities never fetch',async()=>{
 const fetcher=vi.fn();
 expect(await fetchQualificationJobText('bad','123',{fetcher})).toMatchObject({status:'unavailable'});expect(fetcher).not.toHaveBeenCalled();
 for(const body of [{...raw,content:undefined},{...raw,id:456},{...raw,content:'a'.repeat(120001)},{}]){fetcher.mockResolvedValueOnce(new Response(JSON.stringify(body)));expect(await fetchQualificationJobText('greenhouse:figma','123',{fetcher})).toMatchObject({status:'unavailable'});}
 fetcher.mockRejectedValueOnce(Error('private exception'));expect(await fetchQualificationJobText('greenhouse:figma','123',{fetcher})).toMatchObject({status:'unavailable'});
});
it('reads Lever description and list text without inferring publication or hiring guarantee',async()=>{
 const jobId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 const result=await fetchQualificationJobText('lever:spotify',jobId,{fetcher:vi.fn().mockResolvedValue(new Response(JSON.stringify({id:jobId,text:'Engineer',hostedUrl:`https://jobs.lever.co/spotify/${jobId}`,descriptionPlain:'Engineer opening.',lists:[{text:'Requirements',content:'<li>Professional experience</li>'}],additionalPlain:'Salaried role.'}))) });
 expect(result).toMatchObject({status:'available',text:'Engineer opening. Requirements Professional experience Salaried role.'});expect(result).not.toHaveProperty('publishedAt');
});
it('recognizes only exact registered official URLs, not arbitrary or normalized variants',()=>{
 expect(identifyQualificationSource(raw.absolute_url)).toMatchObject({source:'greenhouse:figma',jobId:'123'});
 for(const url of ['https://evil.test/123',raw.absolute_url+'\n','https://boards.greenhouse.io/figma/jobs/../123',raw.absolute_url+'?redirect=https://evil.test'])expect(identifyQualificationSource(url)).toBeNull();
});
it('validates before lookup and owner-filters the exact application without reading files or selections',async()=>{
 const maybeSingle=vi.fn().mockResolvedValue({data:{id,owner_id:owner,company:'Synthetic',role:'Engineer',posting_url:'https://example.test/job',stage:'saved'},error:null});const query={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle};const client={from:vi.fn(()=>query)};
 expect(await loadQualificationJob(client as never,owner,id+' ')).toMatchObject({status:'invalid'});expect(client.from).not.toHaveBeenCalled();
 expect(await loadQualificationJob(client as never,owner,id)).toMatchObject({status:'available',application:{id}});expect(query.eq.mock.calls).toEqual([['owner_id',owner],['id',id]]);expect(client.from.mock.calls).toEqual([['applications']]);
 maybeSingle.mockResolvedValueOnce({data:null,error:null});expect(await loadQualificationJob(client as never,owner,id)).toMatchObject({status:'missing'});
 maybeSingle.mockResolvedValueOnce({data:null,error:{message:'secret'}} as never);expect(await loadQualificationJob(client as never,owner,id)).toMatchObject({status:'unavailable'});
 maybeSingle.mockResolvedValueOnce({data:{id,owner_id:'foreign'},error:null} as never);expect(await loadQualificationJob(client as never,owner,id)).toMatchObject({status:'unavailable'});
});
