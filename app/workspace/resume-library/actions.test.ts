import { beforeEach, expect, it, vi } from 'vitest';
import { saveResumeSelection, saveSkillTags } from './actions';
const m=vi.hoisted(()=>({verify:vi.fn(),origin:vi.fn(),library:vi.fn(),owned:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:m.verify}));vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:m.origin}));vi.mock('@/lib/resume-library-server',()=>({loadLibrary:m.library,ownedDocument:m.owned}));vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
const owner='11111111-1111-4111-8111-111111111111',app='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',doc='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
let upsert:ReturnType<typeof vi.fn>,remove:ReturnType<typeof vi.fn>,from:ReturnType<typeof vi.fn>;
function form(id=app,value=doc){const f=new FormData();f.set('applicationId',id);f.set('documentId',value);return f;}
beforeEach(()=>{
 vi.clearAllMocks();m.origin.mockResolvedValue(undefined);m.library.mockResolvedValue({available:true});m.owned.mockResolvedValue({id:doc});upsert=vi.fn().mockReturnThis();remove=vi.fn().mockReturnThis();
 const selections={upsert,delete:remove,eq:()=>selections,select:()=>selections,then:(resolve:(value:unknown)=>void)=>resolve({data:[{application_id:app,resume_document_id:doc}],error:null}),maybeSingle:async()=>({data:{application_id:app,resume_document_id:doc},error:null})};upsert.mockReturnValue(selections);remove.mockReturnValue(selections);
 const application={select:()=>application,eq:()=>application,maybeSingle:async()=>({data:{id:app},error:null})};
 from=vi.fn(table=>table==='applications'?application:selections);m.verify.mockResolvedValue({user:{id:owner},client:{from}});
});
it('persists a current owned preparation selection without mutating application status',async()=>{
 expect(await saveResumeSelection(form())).toEqual({message:'Preparation resume selection saved. Application status unchanged.'});
 expect(upsert).toHaveBeenCalledWith({application_id:app,owner_id:owner,resume_document_id:doc},{onConflict:'application_id'});
});
it('rejects literal invalid IDs, duplicate fields, foreign documents and unavailable queries',async()=>{
 expect((await saveResumeSelection(form(app+'\n'))).error).toBeTruthy();
 const f=form();f.append('documentId',doc);expect((await saveResumeSelection(f)).error).toBeTruthy();
 m.owned.mockResolvedValue(null);expect((await saveResumeSelection(form())).error).toBeTruthy();expect(upsert).not.toHaveBeenCalled();
 m.library.mockResolvedValue({available:false});expect((await saveResumeSelection(form())).error).toBeTruthy();expect(remove).not.toHaveBeenCalled();
});
it('explicitly clears only one current preparation link with verified absent readback',async()=>{
 const q={delete:remove,select:()=>q,eq:()=>q,then:(resolve:(value:unknown)=>void)=>resolve({data:[{application_id:app}],error:null}),maybeSingle:async()=>({data:null,error:null})};remove.mockReturnValue(q);from.mockImplementation(table=>table==='application_resume_selections'?q:{select:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:{id:app},error:null})})})})});
 expect((await saveResumeSelection(form(app,''))).message).toContain('status unchanged');expect(remove).toHaveBeenCalledTimes(1);expect(upsert).not.toHaveBeenCalled();
});
it('denies origin failures, unverified sessions and missing owned jobs before selection writes',async()=>{
 m.origin.mockRejectedValue(Error('synthetic'));expect((await saveResumeSelection(form())).error).toContain('origin');expect(m.verify).not.toHaveBeenCalled();m.origin.mockResolvedValue(undefined);
 m.verify.mockResolvedValueOnce({user:null});expect((await saveResumeSelection(form())).error).toContain('signed in');
 const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null,error:null})};from.mockReturnValue(q);expect((await saveResumeSelection(form())).error).toContain('not found');expect(upsert).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();
});
it('never treats zero affected selection rows as success',async()=>{
 upsert.mockReturnValue({select:async()=>({data:[],error:null})});expect((await saveResumeSelection(form())).error).toBeTruthy();
});
it('saves parsed skill tags on an owned version only, with readback',async()=>{
 let payload:unknown;const q={eq:()=>q,select:async()=>({data:[{id:doc,skill_tags:['SQL','help desk']}],error:null})};
 from.mockImplementation(()=>({update:(v:unknown)=>{payload=v;return q;}}));
 const f=new FormData();f.set('documentId',doc);f.set('tags','SQL, help desk, sql');
 expect((await saveSkillTags(f)).message).toContain('2 tag');expect(payload).toEqual({skill_tags:['SQL','help desk']});
 m.owned.mockResolvedValueOnce(null);expect((await saveSkillTags(f)).error).toContain('not found');
 const bad=new FormData();bad.set('documentId',doc);bad.set('tags','x'.repeat(61));expect((await saveSkillTags(bad)).error).toBeTruthy();
});
