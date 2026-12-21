import { describe, expect, it } from 'vitest';
import { loadOperationsRecords } from './operations-query';

const app = (o: Record<string, unknown> = {}) => ({ id: 'a1', company: 'Harbor County IT', role: 'Help Desk Analyst', stage: 'applied', posting_url: null, requisition_id: 'REQ-1', canonical_url: null, track: 'main', discovery_source: null, discovery_job_id: null, ...o });
const ev = (o: Record<string, unknown> = {}) => ({ id: 'e1', application_id: 'a1', kind: 'employer_receipt', occurred_at: '2026-12-08T16:30:00Z', dedupe_key: 'k1', deadline_at: null, deadline_tz: null, completed_at: null, resume_version_label: 'RT v2', detail: {}, ...o });

type R = { data?: unknown; count?: number | null; error?: { code?: string; message?: string } | null };
function client(apps: R, events: R) {
  const calls: Array<{ table: string; eq?: [string, string] }> = [];
  return {
    calls,
    from: (table: string) => {
      const entry: { table: string; eq?: [string, string] } = { table };
      calls.push(entry);
      const result = table === 'applications' ? apps : events;
      const b: Record<string, unknown> = {};
      b.select = () => b; b.order = () => b; b.eq = (c: string, v: string) => { entry.eq = [c, v]; return b; };
      b.limit = () => Promise.resolve(result);
      return b;
    },
  };
}

describe('loadOperationsRecords', () => {
  it('maps applications and events, scoped to the owner', async () => {
    const c = client({ data: [app()], count: 1 }, { data: [ev()], count: 1 });
    const r = await loadOperationsRecords(c, 'owner-1');
    expect(r.available && r.complete).toBe(true);
    expect(r.apps?.[0]).toMatchObject({ employer: 'Harbor County IT', title: 'Help Desk Analyst', requisitionId: 'REQ-1', track: 'main' });
    expect(r.events[0]).toMatchObject({ applicationId: 'a1', kind: 'employer_receipt', resumeVersion: 'RT v2' });
    expect(c.calls.map(x => x.eq)).toEqual([['owner_id', 'owner-1'], ['owner_id', 'owner-1']]);
  });
  it('reports unavailable, not empty, when the migration is missing', async () => {
    const r = await loadOperationsRecords(client({ data: null, error: { code: '42703' } }, { data: [] }), 'o');
    expect(r.available).toBe(false); expect(r.apps).toBeNull(); expect(r.notice).toMatch(/migration/);
    const r2 = await loadOperationsRecords(client({ data: [], count: 0 }, { data: null, error: { code: 'PGRST205' } }), 'o');
    expect(r2.available).toBe(false); expect(r2.notice).toMatch(/migration/);
  });
  it('fails closed on other errors, malformed rows and duplicate ids', async () => {
    expect((await loadOperationsRecords(client({ data: null, error: { code: '500' } }, { data: [] }), 'o')).error).toBeTruthy();
    expect((await loadOperationsRecords(client({ data: [app({ track: 'weird' })], count: 1 }, { data: [], count: 0 }), 'o')).error).toBeTruthy();
    expect((await loadOperationsRecords(client({ data: [app()], count: 1 }, { data: [ev({ kind: 'nope' })], count: 1 }), 'o')).error).toBeTruthy();
    expect((await loadOperationsRecords(client({ data: [app(), app()], count: 2 }, { data: [], count: 0 }), 'o')).error).toBeTruthy();
  });
  it('marks a partial load incomplete and ignores events for unknown applications', async () => {
    const r = await loadOperationsRecords(client({ data: [app()], count: 9 }, { data: [ev({ application_id: 'zzz' })], count: 1 }), 'o');
    expect(r.complete).toBe(false); expect(r.events).toEqual([]);
  });
  it.each([null, [], {city:0}, {city:'Bay'}, {city:1.1}, {'not a key':1}])('rejects malformed revision references %j', async fields => {
    const result = await loadOperationsRecords(client({data:[app()],count:1},
      {data:[ev({kind:'prepared',detail:{fields}})],count:1}), 'owner-1');
    expect(result.available).toBe(false);
    expect(result.apps).toBeNull();
  });
  it('never throws', async () => {
    const r = await loadOperationsRecords({ from: () => { throw new Error('boom'); } }, 'o');
    expect(r.error).toBeTruthy();
  });
});

it('does not attach a current résumé to a partial event history', async () => {
  const c = client({data:[app({stage:'saved'})],count:1},
    {data:[ev({kind:'prepared',resume_document_id:'doc'})],count:2});
  const result = await loadOperationsRecords(c,'owner');
  expect(result.complete).toBe(false);
  expect(result.apps?.[0].selectedResumeId).toBeUndefined();
});
