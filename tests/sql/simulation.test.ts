// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';

it('serializes fake-only grants, enforces ownership, scope, policy, expiry and single use, and audits denials', async()=>{
  const {db}=await migratedDatabase();
  try {
    // Synthetic claims exercise SQL; actual Supabase JWT issuance is a separate browser check.
    await db.exec(`create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true),'')::jsonb $$;`);
    const other=await seedOwner(db);
    const {owner,rows}=await seedOwner(db);
    const job=rows.applications[0].id, doc=rows.resume_documents[0].id;
    const claims=async (sub:string,role='authenticated',guest=false)=>db.query(
      "select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub,role,session_id:randomUUID(),is_anonymous:guest})]);
    async function decide(action:string,id:string|null=null,app=job,document=doc,scope={[job]:doc}) {
      const result=await db.query<{d:{authorization_id:string;decision:string;policy_versions:Record<string,number>}}>(
        'select public.simulation_decision($1,$2,$3,1,5,$4,$5) d',[action,id,JSON.stringify(scope),app,document]);
      return result.rows[0].d;
    }
    await expect(decide('issue')).rejects.toThrow(/Owner session/);
    await claims(owner,'service_role');
    await expect(decide('issue')).rejects.toThrow(/Owner session/);
    await claims(owner,'authenticated',true);
    await expect(decide('issue')).rejects.toThrow(/Owner session/);
    await claims(owner);
    await expect(decide('submit')).rejects.toThrow(/Unknown/);
    expect((await decide('issue',null,job,doc,{[other.rows.applications[0].id]:doc})).decision).toBe('invalid_scope');
    const issue=await decide('issue');
    const id=issue.authorization_id;
    expect(issue.decision).toBe('issued');
    expect((await decide('fake_submit',null)).decision).toBe('no_authorization');
    expect((await decide('fake_submit',id,randomUUID())).decision).toBe('not_in_batch');
    expect((await decide('fake_submit',id,job,randomUUID())).decision).toBe('wrong_resume');
    const rule=randomUUID();
    await db.query("insert into operating_policy(owner_id,rule_id,version,instruction,kind,subject) values($1,$2,1,'Pause','hold','')",[owner,rule]);
    expect((await decide('fake_submit',id)).decision).toBe('policy_block:'+rule+':v1');
    await db.query("insert into operating_policy(owner_id,rule_id,version,instruction,kind,subject) values($1,$2,2,'Resume','disabled','')",[owner,rule]);
    await asOwner(db,other.owner);
    await claims(other.owner);
    expect((await decide('revoke',id)).decision).toBe('no_authorization');
    expect((await db.query('select * from simulation_grants')).rows).toEqual([]);
    await asOwner(db,owner);
    await claims(owner);
    expect(await decide('fake_submit',id)).toMatchObject({decision:'reserved',policy_versions:{[rule]:2,core:1}});
    expect((await decide('fake_submit',id)).decision).toBe('limit_reached');
    const next=(await decide('issue')).authorization_id;
    expect((await decide('fake_submit',next)).decision).toBe('already_attempted');
    await decide('revoke',next);
    expect((await decide('fake_submit',next)).decision).toBe('revoked');
    await expect(db.exec('delete from simulation_audit')).rejects.toThrow(/permission denied/);
    await expect(db.exec('update simulation_grants set revoked_at=null')).rejects.toThrow(/permission denied/);
    await expect(db.exec('insert into simulation_grants default values')).rejects.toThrow(/permission denied/);
    // Fixture clock change, never available to the authenticated test role.
    await db.exec('reset role');
    await db.query("update simulation_grants set granted_at=now()-interval '2 minutes', expires_at=now()-interval '1 minute' where id=$1",[id]);
    await asOwner(db,owner);
    expect((await decide('fake_submit',id)).decision).toBe('expired');
    const audit=await db.query('select decision,policy_versions from simulation_audit where authorization_id=$1',[id]);
    expect(audit.rows).toHaveLength(7);
    expect(audit.rows).toContainEqual({decision:'expired',policy_versions:{core:1,[rule]:2}});
    await asOwner(db,null);
    await expect(decide('issue')).rejects.toThrow(/permission denied/);
  } finally {await db.close();}
},20000);
