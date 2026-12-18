// @vitest-environment node
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { it,expect } from 'vitest';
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
    expect(await status()).toBe('ready');
    expect((await db.query('select * from sandbox_receipts')).rows).toHaveLength(0);
    const pending=await submit(grant);
    expect(pending.decision).toBe('pending');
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
