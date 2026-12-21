// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { actionClient } from './action-client';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';
import { markPrepared } from '@/app/workspace/prepare/prepared-action';

const session = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: session }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

it('rechecks changes committed after the action reads its snapshot, even on the no-op path', async () => {
  const {db} = await migratedDatabase();
  try {
    const other = await seedOwner(db);
    const {owner, rows} = await seedOwner(db);
    const job = rows.applications[0].id;
    const doc = rows.resume_documents[0];
    const request = new FormData();
    for (const [k,v] of Object.entries({applicationId:job, documentId:doc.id, fields:'reviewed',
        legal:'personally-completed', keys:'city', versions:'1'})) request.set(k,v);

    const client = actionClient(db);
    let between: () => Promise<unknown> = async () => undefined;
    session.mockResolvedValue({ user:{id:owner}, client:{
      from:client.from,
      rpc:async (fn:string,args:Record<string,unknown>)=>{
        await between();
        return client.rpc(fn,args);
      },
    }});
    const fact = (n:number)=>db.query("insert into candidate_facts(owner_id,key,revision,category,provenance,value) values ($1,'city',$2,'field','owner_confirmed','Fictional Bay')",[owner,n]);
    const rule = randomUUID();
    const policy = (n:number,kind:string)=>db.query("insert into operating_policy(owner_id,rule_id,version,instruction,kind,subject) values($1,$2,$3,'Check the role',$4,'')",[owner,rule,n,kind]);
    const marks = async () => (await db.query<{detail:unknown}>("select * from application_events where kind='prepared' order by occurred_at")).rows;
    await fact(1);
    between = () => fact(2);
    expect((await markPrepared(request)).error).toMatch(/changed/);
    request.set('versions','2');
    between = () => policy(1,'hold');
    expect((await markPrepared(request)).error).toMatch(/changed/);
    const direct = async () => (await db.query<{result:string}>("select record_prepared($1,$2,$3,$4) as result",
      [job,doc.id,'{"city":2}',JSON.stringify([{ruleId:rule,version:1}])])).rows[0].result;
    expect(await direct()).toBe('changed');
    await policy(2,'disabled');
    between = () => db.query('delete from application_resume_selections where application_id=$1',[job]);
    expect((await markPrepared(request)).error).toMatch(/changed/);
    await db.query('insert into application_resume_selections(owner_id,application_id,resume_document_id) values($1,$2,$3)',[owner,job,doc.id]);
    between = () => db.query("update applications set stage='applied' where id=$1",[job]);
    expect((await markPrepared(request)).error).toMatch(/changed/);
    await db.query("update applications set stage='saved' where id=$1",[job]);
    expect(await marks()).toHaveLength(1); // only the original seed
    between = async () => undefined;
    expect((await markPrepared(request)).message).toContain('Marked ready');
    expect((await markPrepared(request)).message).toContain('Already');
    const saved = await marks();
    expect(saved).toHaveLength(2);
    expect(saved[1]).toMatchObject({owner_id:owner, application_id:job, source:'manual',
      resume_document_id:doc.id, resume_version_label:doc.friendly_name+' — '+doc.version_label,
      dedupe_key:expect.stringMatching(new RegExp('^prepared:'+job+':'+doc.id+':[0-9a-f-]{36}$'))});
    expect(saved[1].detail).toEqual({fields:{city:2},policy:[{ruleId:rule,version:2}]});
    between = () => db.query("insert into application_events(owner_id,application_id,kind) values ($1,$2,'blocker_opened')",[owner,job]);
    expect((await markPrepared(request)).error).toMatch(/blocker/);
    expect(await marks()).toEqual(saved);
    await asOwner(db,other.owner);
    expect(await direct()).toBe('changed');
    await asOwner(db,null);
    await expect(direct()).rejects.toThrow(/permission denied/);
  } finally { await db.close(); }
},20000);
