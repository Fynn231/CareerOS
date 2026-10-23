import { expect, it, vi } from 'vitest';
import { loadLibrary } from './resume-library-server';
const owner='11111111-1111-4111-8111-111111111111';
it('fails closed for missing, truncated or failed metadata and Storage queries', async()=>{
 for(const response of [{data:[],error:null,count:null},{data:[],error:null,count:1},{data:null,error:{code:'42P01'},count:null}]) {
  const query={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockResolvedValue(response)};
  const client={from:vi.fn(()=>query),storage:{from:vi.fn(()=>({list:vi.fn().mockResolvedValue({data:[],error:null})}))}};
  expect((await loadLibrary(client as never,owner)).available).toBe(false);
 }
});
it('accepts a verified empty library only with a working private bucket',async()=>{
 const query={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockResolvedValue({data:[],error:null,count:0})};
 const list=vi.fn().mockResolvedValue({data:[],error:null});
 const client={from:vi.fn((table:string)=>table==='application_resume_selections'?{select:()=>({eq:async()=>({error:null,count:0})})}:query),storage:{from:vi.fn(()=>({list}))}};
 expect(await loadLibrary(client as never,owner)).toEqual({documents:[],available:true,error:null});
 list.mockResolvedValue({data:null,error:{message:'synthetic failure'}} as never);
 expect((await loadLibrary(client as never,owner)).available).toBe(false);
});
