import { beforeEach, expect, it, vi } from 'vitest';
import { saveJobDescription } from './description-action';
const m=vi.hoisted(()=>({verify:vi.fn(),origin:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:m.verify}));vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:m.origin}));vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
const owner='11111111-1111-4111-8111-111111111111',app='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
let update:ReturnType<typeof vi.fn>,eqs:string[][],result:{data:unknown;error:unknown};
const form=(d='Tier 1 help desk',id=app)=>{const f=new FormData();f.set('applicationId',id);f.set('description',d);return f;};
beforeEach(()=>{vi.clearAllMocks();eqs=[];result={data:[{id:app}],error:null};m.origin.mockResolvedValue(undefined);
 const q={eq:(c:string,v:string)=>{eqs.push([c,v]);return q;},select:async()=>result};update=vi.fn(()=>q);
 m.verify.mockResolvedValue({user:{id:owner},client:{from:()=>({update})}});});
it('saves an owner-scoped description and clears with empty text',async()=>{
 expect((await saveJobDescription(form(' Tier 1\r\nhelp desk '))).message).toContain('saved');
 expect(update).toHaveBeenLastCalledWith({description:'Tier 1\nhelp desk'});expect(eqs).toContainEqual(['owner_id',owner]);
 expect((await saveJobDescription(form('   '))).message).toContain('cleared');expect(update).toHaveBeenLastCalledWith({description:null});
});
it('rejects bad input before writing and never reports zero rows as success',async()=>{
 expect((await saveJobDescription(form('x'.repeat(20001)))).error).toBeTruthy();
 expect((await saveJobDescription(form('a\u0000b'))).error).toBeTruthy();
 expect((await saveJobDescription(form('ok','nope'))).error).toBeTruthy();
 expect(update).not.toHaveBeenCalled();
 result={data:[],error:null};expect((await saveJobDescription(form())).error).toBeTruthy();
 m.origin.mockRejectedValueOnce(Error());expect((await saveJobDescription(form())).error).toContain('origin');
});
