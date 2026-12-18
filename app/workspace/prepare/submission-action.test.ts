import {beforeEach,expect,it,vi} from 'vitest';
import {confirmSubmission} from './submission-action';
const m=vi.hoisted(()=>({auth:vi.fn(),origin:vi.fn(),revalidate:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:m.auth}));
vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:m.origin}));
vi.mock('next/cache',()=>({revalidatePath:m.revalidate}));
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function form(extra:Record<string,string>={}){const f=new FormData();Object.entries({applicationId:id,appliedDate:'2026-01-01',confirmed:'yes',...extra}).forEach(([k,v])=>f.set(k,v));return f;}
const select=vi.fn(),eq=vi.fn(),update=vi.fn(),from=vi.fn();
beforeEach(()=>{vi.clearAllMocks();eq.mockReturnValue({eq,select});update.mockReturnValue({eq});from.mockReturnValue({update});select.mockResolvedValue({data:[{id}],error:null});m.origin.mockResolvedValue(undefined);m.auth.mockResolvedValue({user:{id:'owner'},client:{from},error:null});});
it('requires explicit confirmation and real non-future dates before touching auth or data',async()=>{
 for(const values of ([{confirmed:''},{appliedDate:'2026-02-30'},{appliedDate:'2999-01-01'},{applicationId:'invalid'}] as Record<string,string>[]))expect((await confirmSubmission(form(values))).error).toBeTruthy();
 expect(m.auth).not.toHaveBeenCalled();expect(from).not.toHaveBeenCalled();
});
it('rejects ambiguous repeated confirmation values',async()=>{const f=form();f.append('confirmed','yes');expect((await confirmSubmission(f)).error).toBeTruthy();expect(from).not.toHaveBeenCalled();});
it('checks origin and verified session before update',async()=>{m.origin.mockRejectedValueOnce(Error());expect((await confirmSubmission(form())).error).toBe('Invalid request origin.');m.auth.mockResolvedValueOnce({user:null,client:null,error:null});expect((await confirmSubmission(form())).error).toBe('You must be signed in.');expect(from).not.toHaveBeenCalled();});
it('updates only submission fields for the verified owner and saved stage, then refreshes all affected pages',async()=>{
 expect((await confirmSubmission(form())).message).toContain('Submission recorded');expect(update).toHaveBeenCalledWith({stage:'applied',applied_date:'2026-01-01',reported_submission_date:'2026-01-01'});
 expect(eq.mock.calls).toEqual([['id',id],['owner_id','owner'],['stage','saved']]);expect(m.revalidate.mock.calls.flat()).toEqual(['/workspace','/workspace/today','/workspace/prepare','/workspace/operations']);
});
it.each([{data:[],error:null},{data:null,error:{message:'private database details'}}])('does not claim success or invalidate on stale stage or failed write',async result=>{select.mockResolvedValue(result);expect((await confirmSubmission(form())).error).toContain('not recorded');expect(m.revalidate).not.toHaveBeenCalled();});
