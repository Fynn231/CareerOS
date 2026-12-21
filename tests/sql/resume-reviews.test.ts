// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';
import { actionClient } from './action-client';
import { reviewPdf } from '@/app/workspace/prepare/review-action';
import { loadReviews } from '@/lib/resume-reviews';

const auth=vi.hoisted(()=>({session:vi.fn(),origin:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:auth.session}));
vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:auth.origin}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));

it('requires the exact selected PDF, fresh owner review and matching stored bytes, with append-only private history',async()=>{
  const {db}=await migratedDatabase();
  try {
    const other=await seedOwner(db);
    const {owner,rows,bytes}=await seedOwner(db);
    const client=actionClient(db);
    auth.session.mockResolvedValue({user:{id:owner},client});
    const doc=rows.resume_documents[0];
    const app=rows.applications[0].id;
    const form=new FormData();
    const fields={application:app,document:doc.id,digest:doc.sha256,revision:'1',layout:'checked',text:'checked',facts:'checked'};
    for (const [name,value] of Object.entries(fields)) form.set(name,value);
    for (const [name,value] of Object.entries({...fields,application:other.rows.applications[0].id,
      document:other.rows.resume_documents[0].id,digest:'f'.repeat(64),revision:'2',layout:'',text:'',facts:''})) {
      form.set(name,value);
      expect((await reviewPdf({},form)).error).toBeTruthy();
      form.set(name,fields[name as keyof typeof fields]);
    }
    auth.origin.mockRejectedValueOnce(Error());
    expect((await reviewPdf({},form)).error).toBeTruthy();
    expect(await loadReviews(client,owner)).toEqual([]);
    expect((await reviewPdf({},form)).message).toMatch(/approved/);
    expect((await reviewPdf({},form)).error).toBeTruthy();
    expect(await loadReviews(client,owner)).toMatchObject([{document_id:doc.id,digest:doc.sha256,revision:1}]);
    await expect(db.query('update resume_reviews set revision=2')).rejects.toMatchObject({code:'42501'});
    await expect(db.query('delete from resume_reviews')).rejects.toMatchObject({code:'42501'});
    form.set('revision','2');
    await db.query('delete from storage.objects where name=$1',[doc.object_path]);
    const wrong=Buffer.from(bytes);
    wrong[30]^=1;
    await db.query("insert into storage.objects values ('careeros-resumes',$1,$2)",[doc.object_path,wrong]);
    expect((await reviewPdf({},form)).error).toBeTruthy();
    expect(await loadReviews(client,owner)).toHaveLength(1);
    await asOwner(db,other.owner);
    expect(await loadReviews(client,owner)).toEqual([]);
    await asOwner(db,null);
    await expect(db.query('select * from resume_reviews')).rejects.toMatchObject({code:'42501'});
  } finally {await db.close();}
});
