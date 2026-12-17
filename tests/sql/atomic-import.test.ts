// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';

it('rolls back new jobs and existing-job events together on a late SQL failure', async () => {
  const { db } = await migratedDatabase();
  try {
    const other = await seedOwner(db);
    const { owner, rows } = await seedOwner(db);
    const app = { id: randomUUID(), owner_id: owner, company: 'Lake', role: 'Analyst', stage: 'saved', track: 'main' };
    const event = { application_id: rows.applications[0].id, owner_id: owner, kind: 'recruiter_reply',
      occurred_at: '2026-12-17T09:00:00Z', dedupe_key: 'fictional:1', source: 'manual', detail: {} };
    const second = { ...event, application_id: app.id, dedupe_key: 'fictional:2' };
    const call = (apps: unknown[], events: unknown[]) => db.query(
      'select public.import_application_records($1::jsonb,$2::jsonb) as result',
      [JSON.stringify(apps),JSON.stringify(events)]);
    await expect(call([app], [event, { ...second, kind: 'invalid' }])).rejects.toThrow(/kind_check/);
    await expect(call([app], [event, { ...second, application_id: other.rows.applications[0].id }])).rejects.toThrow(/foreign key|row-level/);
    await expect(call([{ ...app, owner_id: other.owner }], [])).rejects.toThrow(/owner/);
    expect((await db.query('select id from applications where id=$1',[app.id])).rows).toEqual([]);
    expect((await db.query('select id from application_events where dedupe_key=$1',[event.dedupe_key])).rows).toEqual([]);
    expect((await call([app],[event,second])).rows).toEqual([{result:{applications:1,events:2}}]);
    expect((await db.query('select source from application_events where application_id=$1',[app.id])).rows).toEqual([{source:'import'}]);
    await expect(call([], [event])).rejects.toThrow(/duplicate key/);
    await asOwner(db,null);
    await expect(call([], [])).rejects.toThrow(/permission denied/);
  } finally { await db.close(); }
}, 20000);
