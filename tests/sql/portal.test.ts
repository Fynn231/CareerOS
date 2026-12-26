// @vitest-environment node
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterEach,it,expect,vi } from 'vitest';
import { submitFictional,captureFictional } from '@/app/workspace/simulation/portal-actions';
import { sandboxOrigin,appOrigin } from '@/lib/supabase/sandbox.mjs';

const boundary=vi.hoisted(()=>({identity:vi.fn(),origin:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({getVerifiedUser:boundary.identity}));
vi.mock('@/lib/security/same-origin',()=>({assertSameOrigin:boundary.origin}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
afterEach(()=>vi.unstubAllEnvs());
import { asOwner,seedOwner,migratedDatabase } from './sandbox';
import { actionClient } from './action-client';
import { loadOperationsRecords } from '@/lib/operations-query';
import { deriveStatus } from '@/lib/application-records';
import { loadProgress } from '@/lib/submission-progress';
import { outcomes } from '@/lib/outcomes';

it('runs a disposable fictional portal from prepared job through independent receipt capture, retry and progress',async()=>{
  const {db}=await migratedDatabase();
  try {
    await db.exec(`create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true),'')::jsonb $$;`);
    await db.exec(readFileSync('scripts/sandbox/portal.sql','utf8'));
    const other=await seedOwner(db);
    const {owner,rows}=await seedOwner(db);
    const client=actionClient(db);
    const job=rows.applications[0].id;
    const doc=rows.resume_documents[0];
    async function identity(sub:string) {
      await asOwner(db,sub);
      await db.query("select set_config('request.jwt.claims',$1,false)",
        [JSON.stringify({role:'authenticated',sub,session_id:randomUUID(),is_anonymous:false})]);
    }
    await identity(owner);
    const status=async()=>{
      const records=await loadOperationsRecords(client,owner);
      expect(records.complete).toBe(true);
      return deriveStatus(records.apps!.find(a=>a.id===job)!,records.events);
    };
    async function permission(action:string,id:string|null=null) {
      const result=await db.query<{d:{authorization_id:string;decision:string}}>(
        'select public.simulation_decision($1,$2,$3,1,5,null,null) d',[action,id,JSON.stringify({[job]:doc.id})]);
      return result.rows[0].d.authorization_id;
    }
    async function submit(id:string,rev=1,digest=doc.sha256) {
      const r=await db.query<{d:{decision:string;receipt:string}}>('select public.sandbox_submit($1,$2,$3,$4,$5) d',[job,id,doc.id,digest,rev]);
      return r.rows[0].d;
    }
    expect(await status()).toBe('ready');
    const revoked=await permission('issue');
    await permission('revoke',revoked);
    expect((await submit(revoked)).decision).toBe('revoked');
    expect((await submit(randomUUID())).decision).toBe('no_authorization');
    const grant=await permission('issue');
    expect((await submit(grant)).decision).toBe('unknown_fixture');
    await db.query("update applications set company='Copper Kite Observatory',role='Operations analyst',requisition_id='CK-41' where id=$1",[job]);
    expect((await submit(grant)).decision).toBe('review_city');
    await db.query("insert into candidate_facts(owner_id,key,revision,value,category,provenance) values ($1,'city',1,'North Bay','field','owner_confirmed')",[owner]);
    expect((await submit(grant,2)).decision).toBe('review_city');
    expect((await submit(grant)).decision).toBe('review_pdf');
    await db.query('insert into resume_reviews(application_id,document_id,digest,revision) values ($1,$2,$3,1)',[job,doc.id,doc.sha256]);
    expect((await submit(grant,1,'a'.repeat(64))).decision).toBe('review_pdf');
    const rule=randomUUID();
    const policy=(n:number,kind:string)=>db.query("insert into operating_policy(owner_id,rule_id,version,application_id,instruction,kind,subject) values ($1,$2,$3,$4,'Pause fixture',$5,'')",[owner,rule,n,job,kind]);
    await policy(1,'hold');
    expect((await submit(grant)).decision).toContain('policy_block:');
    await policy(2,'disabled');
    const field = (rev:number)=>db.query("insert into candidate_facts(owner_id,key,revision,value,category,provenance) values ($1,'district',$2,'East','field','owner_confirmed')",[owner,rev]);
    const review = (district:number)=>db.query<{status:string}>('select public.record_prepared($1,$2,$3,$4) status',
      [job,doc.id,JSON.stringify({district}),JSON.stringify([{ruleId:rule,version:2}])]);
    await field(1);
    expect((await review(1)).rows[0].status).toBe('recorded');
    await field(2);
    expect((await submit(grant)).decision).toBe('review_fields');
    expect((await db.query("select decision from simulation_audit where authorization_id=$1 and decision in ('review_fields','reserved')",[grant])).rows)
      .toEqual([{decision:'review_fields'}]);
    expect((await review(2)).rows[0].status).toBe('recorded');
    expect(await status()).toBe('ready');
    expect((await db.query('select * from sandbox_receipts')).rows).toHaveLength(0);
    // Exercise both real actions through the same in-process SQL functions.
    const rpc=vi.fn(async (fn:string,p:Record<string,unknown>)=>{
      if (fn==='sandbox_submit') {
        const r=await db.query<{d:unknown}>('select public.sandbox_submit($1,$2,$3,$4,$5) d',
          [p.p_job,p.p_grant,p.p_document,p.p_digest,p.p_city_revision]);
        return {data:r.rows[0].d,error:null};
      }
      if (fn==='sandbox_capture') {
        const r=await db.query<{id:string}>('select public.sandbox_capture($1) id',[p.p_receipt]);
        return {data:r.rows[0].id,error:null};
      }
      throw Error('Unexpected operation');
    });
    boundary.identity.mockResolvedValue({client:{...client,rpc},user:{id:owner,is_anonymous:false}});
    const form=new FormData();
    form.set('item',[job,doc.id,doc.sha256,1].join('/'));
    form.set('review','checked');
    form.set('grant',grant);
    vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX','1');
    vi.stubEnv('APP_ORIGIN',appOrigin);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','fixture');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://other.test');
    expect((await submitFictional({},form)).error).toBeTruthy();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',sandboxOrigin);
    boundary.origin.mockRejectedValueOnce(Error());
    expect((await submitFictional({},form)).error).toBeTruthy();
    boundary.identity.mockResolvedValueOnce({client,user:{id:owner,is_anonymous:true}});
    expect((await submitFictional({},form)).error).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
    // An already-expired row exists only in this disposable test database.
    // Dismissal must occur even after file verification, without a reserved attempt.
    await db.exec('reset role');
    const expired=randomUUID();
    await db.query(`insert into simulation_grants(id,owner_id,scope,max_actions,granted_at,expires_at)
      values($1,$2,$3,1,now()-interval '6 minutes',now()-interval '1 minute')`,
      [expired,owner,JSON.stringify({[job]:doc.id})]);
    await identity(owner);
    form.set('grant',expired);
    expect((await submitFictional({},form)).outcomes?.[0]).toMatchObject({outcome:'blocked',issue:'Permission expired.'});
    expect((await db.query('select decision from simulation_audit where authorization_id=$1',[expired])).rows)
      .toEqual([{decision:'expired'}]);
    expect((await db.query('select id from sandbox_receipts')).rows).toHaveLength(0);
    expect(await status()).toBe('ready');
    form.set('grant',grant);
    const action=await submitFictional({},form);
    expect(action.outcomes?.[0].outcome).toBe('receipt_ready');
    const pending=(await db.query<{receipt:string}>(
      "select id receipt from sandbox_receipts where application_id=$1",[job])).rows[0];
    expect(action.outcomes?.[0]).toMatchObject({receipt:pending.receipt});
    expect(await status()).toBe('pending_confirmation');
    expect((await loadProgress(client,owner))?.total).toBe(0);
    expect((await submit(grant)).decision).toBe('limit_reached');
    const capture=(id:string)=>db.query('select public.sandbox_capture($1) id',[id]);
    await expect(capture(randomUUID())).rejects.toThrow(/unavailable/);
    await identity(other.owner);
    await expect(capture(pending.receipt)).rejects.toThrow(/unavailable/);
    expect((await db.query('select * from sandbox_receipts')).rows).toEqual([]);
    await identity(owner);
    await expect(db.query('delete from sandbox_receipts')).rejects.toMatchObject({code:'42501'});
    const formCapture=new FormData();
    formCapture.set('receipt',pending.receipt);
    expect((await captureFictional({},formCapture)).message).toContain('captured');
    expect((await capture(pending.receipt)).rows).toEqual([{id:pending.receipt}]);
    await capture(pending.receipt);
    expect(await status()).toBe('confirmed');
    expect((await loadProgress(client,owner))?.total).toBe(20);
    const result=await loadOperationsRecords(client,owner);
    expect(result.events.filter(e=>e.kind==='portal_confirmation')).toHaveLength(1);
    expect(outcomes(result.apps!,result.events,'version')[0].id).toBe('file:'+doc.id);
    expect((await db.query("select policy_versions from simulation_audit where decision='reserved'")).rows)
      .toEqual([{policy_versions:{core:1,[rule]:2}}]);
    await asOwner(db,null);
    await expect(capture(pending.receipt)).rejects.toMatchObject({code:'42501'});
  } finally {await db.close();}
});
