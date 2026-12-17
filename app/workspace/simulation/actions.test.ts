import { afterEach, expect, it, vi } from 'vitest';
import { sandboxOrigin } from '@/lib/supabase/sandbox.mjs';
import { changeSimulationGrant } from './actions';

const boundary=vi.hoisted(()=>({origin:vi.fn(),session:vi.fn(),rpc:vi.fn()}));
vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:boundary.origin}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:boundary.session}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks();});

it('never calls the RPC outside the sandbox, without an owner, without consent or for outbound actions',async()=>{
  const form=new FormData();
  const job='a1111111-1111-4111-8111-111111111111',doc='b2222222-2222-4222-8222-222222222222';
  for(const [k,v] of Object.entries({action:'issue',scope:job+'/'+doc,minutes:'5',limit:'1',consent:'fake_submit'})) form.set(k,v);
  const save=()=>changeSimulationGrant({},form);
  vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX','1');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','fictional');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://example.invalid');
  expect((await save()).error).toMatch(/sandbox/);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',sandboxOrigin);
  boundary.origin.mockRejectedValueOnce(Error());
  expect((await save()).error).toMatch(/origin/);
  expect(boundary.session).not.toHaveBeenCalled();
  boundary.session.mockResolvedValueOnce({user:{is_anonymous:true},client:{rpc:boundary.rpc}});
  expect((await save()).error).toMatch(/Sign in/);
  form.delete('consent');
  expect((await save()).error).toMatch(/Confirm/);
  form.set('action','submit');
  expect((await save()).error).toMatch(/Invalid/);
  expect(boundary.rpc).not.toHaveBeenCalled();
  form.set('action','issue');
  form.set('consent','fake_submit');
  boundary.session.mockResolvedValue({user:{id:job,is_anonymous:false},client:{rpc:boundary.rpc}});
  boundary.rpc.mockResolvedValueOnce({data:{authorization_id:doc,decision:'issued'}});
  expect((await save()).message).toMatch(/No submission/);
  expect(boundary.rpc).toHaveBeenCalledExactlyOnceWith('simulation_decision',{
    p_action:'issue',p_grant:null,p_scope:{[job]:doc},p_limit:1,p_minutes:5,p_job:null,p_document:null,
  });
});
