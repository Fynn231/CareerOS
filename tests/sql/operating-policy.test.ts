// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { actionClient } from './action-client';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';
import { withPolicyReasons } from '@/lib/policy-queue';
import { loadOperationsRecords } from '@/lib/operations-query';
import { countApplications, rankToday } from '@/lib/application-records';
import { exportRecordsCsv } from '@/lib/records-export';
import { loadPolicies } from '@/lib/operating-policy-server';
import { saveInstruction } from '@/app/workspace/prepare/policy-action';
import { markPrepared } from '@/app/workspace/prepare/prepared-action';

const auth = vi.hoisted(() => ({ session: vi.fn(), origin: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: auth.session }));
vi.mock('@/lib/security/same-origin', () => ({ assertSameOrigin: auth.origin }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

it('enforces persisted instructions even on a direct action, preserves revisions and isolates accounts', async()=>{
  const {db}=await migratedDatabase();
  try {
    const other=await seedOwner(db);
    const {owner,rows}=await seedOwner(db);
    const client=actionClient(db);
    auth.session.mockResolvedValue({user:{id:owner},client});
    const id=rows.applications[0].id;
    const rule=new FormData();
    for(const [k,v] of Object.entries({scope:id,instruction:'Verify the schedule',kind:'hold',version:'0'})) rule.set(k,v);
    auth.origin.mockRejectedValueOnce(Error());
    expect((await saveInstruction(rule)).error).toMatch(/origin/);
    rule.set('scope',other.rows.applications[0].id);
    expect((await saveInstruction(rule)).error).toBeTruthy();
    rule.set('scope',id);
    expect((await saveInstruction(rule)).message).toBeTruthy();
    const read=async()=> (await loadPolicies(client,owner))!.rules;
    const [first]=await read();
    const review=new FormData();
    for(const [k,v] of Object.entries({applicationId:id,documentId:rows.resume_documents[0].id,
      fields:'reviewed',legal:'none',keys:'',rules:'[]'})) review.set(k,v);
    expect((await markPrepared(review)).error).toContain('Verify the schedule');
    const checkQueue = async () => {
      const data = await withPolicyReasons(client,owner,await loadOperationsRecords(client,owner));
      const apps = data.apps!, events = data.events;
      return {counts:countApplications(apps,events),queue:rankToday({apps,events,leads:[],now:new Date()}),csv:exportRecordsCsv(apps,events)};
    };
    const held = await checkQueue();
    expect(held.counts).toMatchObject({ready:0,blocked:1});
    expect(held.queue.blocked[0].issue).toContain('Verify the schedule');
    expect(held.csv).not.toContain('Verify the schedule');
    rule.set('rule',first.rule_id);
    rule.set('version','1');
    rule.set('kind','disabled');
    expect((await saveInstruction(rule)).message).toBeTruthy();
    expect((await saveInstruction(rule)).error).toBeTruthy();
    expect(await read()).toMatchObject([{version:2,supersedes:1,kind:'disabled'},first]);
    expect((await checkQueue()).counts).toMatchObject({ready:1,blocked:0});
    expect((await markPrepared(review)).message).toMatch(/Already/);
    await expect(db.exec('delete from operating_policy')).rejects.toThrow(/permission denied/);
    await expect(db.exec("update operating_policy set kind='disabled'")).rejects.toThrow(/permission denied/);
    await asOwner(db,other.owner);
    expect(await read()).toEqual([]);
    await asOwner(db,null);
    expect(await loadPolicies(client,owner)).toBeNull();
  } finally {await db.close();}
},20000);
