import { describe, expect, it } from 'vitest';
import { runBatch, type BatchItem, type PortalAdapter, type PortalResult } from './execution-engine';
import type { Authorization } from './authorization-policy';

const T0 = new Date('2026-12-10T12:00:00Z');
const auth = (over: Partial<Authorization> = {}): Authorization => ({
  id: 'a', applicationIds: ['p1', 'p2', 'p3'], actions: ['submit'], grantedAt: '2026-12-10T10:00:00Z',
  expiresAt: '2026-12-10T18:00:00Z', revokedAt: null, maxActions: 10, ...over });
const item = (id: string, over: Partial<BatchItem> = {}): BatchItem => ({ applicationId: id, ready: true, resumeVersion: 'RT v1', alreadyConfirmed: false, ...over });

// Fake portal: scripted results per application, records every call. No network.
const fake = (script: Record<string, PortalResult | 'throw'>) => {
  const calls: string[] = [];
  const adapter: PortalAdapter = { async submit(id) { calls.push(id); const r = script[id]; if (r === 'throw') throw new Error('boom'); return r ?? { kind: 'failed', note: 'unscripted' }; } };
  return { adapter, calls };
};
const ok = (n: string): PortalResult => ({ kind: 'confirmed', evidence: 'portal_confirmation', evidenceId: n });

describe('execution engine against a fake portal', () => {
  it('does nothing without authorization', async () => {
    const f = fake({ p1: ok('c1') });
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: null, items: [item('p1')], adapter: f.adapter, now: () => T0 });
    expect(f.calls).toEqual([]);
    expect(r[0]).toMatchObject({ outcome: 'skipped', reason: 'no_authorization' });
  });
  it('skips applications outside the batch, not ready, or without a résumé version', async () => {
    const f = fake({ p1: ok('c1') });
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth(), items: [item('zz'), item('p1', { ready: false }), item('p2', { resumeVersion: null })], adapter: f.adapter, now: () => T0 });
    expect(f.calls).toEqual([]);
    expect(r.map(x => (x as { reason: string }).reason)).toEqual(['not_in_batch', 'not_ready', 'no_resume_version']);
  });
  it('counts confirmed only with portal evidence, and records the evidence id', async () => {
    const f = fake({ p1: ok('conf-9') });
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth(), items: [item('p1')], adapter: f.adapter, now: () => T0 });
    expect(r[0]).toEqual({ applicationId: 'p1', outcome: 'confirmed', evidence: 'portal_confirmation', evidenceId: 'conf-9' });
  });
  it('turns an unclear result or a thrown error into pending confirmation, never success', async () => {
    const f = fake({ p1: { kind: 'unclear', note: 'page timed out' }, p2: 'throw' });
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth(), items: [item('p1'), item('p2')], adapter: f.adapter, now: () => T0 });
    expect(r.map(x => x.outcome)).toEqual(['pending_confirmation', 'pending_confirmation']);
  });
  it('blocks only the affected application on an email code or CAPTCHA and continues with the rest', async () => {
    const f = fake({ p1: { kind: 'needs_human', issue: 'Email code needed', nextAction: 'Enter the code', group: 'verification' }, p2: ok('c2'), p3: { kind: 'needs_human', issue: 'CAPTCHA', nextAction: 'Solve it', group: 'captcha' } });
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth(), items: [item('p1'), item('p2'), item('p3')], adapter: f.adapter, now: () => T0 });
    expect(r.map(x => x.outcome)).toEqual(['blocked', 'confirmed', 'blocked']);
    expect(f.calls).toEqual(['p1', 'p2', 'p3']);
  });
  it('never submits an already-confirmed or repeated application twice', async () => {
    const f = fake({ p1: ok('c1'), p2: ok('c2') });
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth(), items: [item('p1', { alreadyConfirmed: true }), item('p2'), item('p2')], adapter: f.adapter, now: () => T0 });
    expect(f.calls).toEqual(['p2']);
    expect(r.map(x => (x as { reason?: string }).reason)).toEqual(['already_confirmed', undefined, 'duplicate_in_batch']);
  });
  it('stops mid-batch when authorization expires or is revoked', async () => {
    const f = fake({ p1: ok('c1'), p2: ok('c2'), p3: ok('c3') });
    let clock = T0;
    const adapter: PortalAdapter = { async submit(id, v) { const res = await f.adapter.submit(id, v); clock = new Date('2026-12-10T19:00:00Z'); return res; } };
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth(), items: [item('p1'), item('p2'), item('p3')], adapter, now: () => clock });
    expect(r.map(x => x.outcome)).toEqual(['confirmed', 'skipped', 'skipped']);
    expect(f.calls).toEqual(['p1']);
    const g = fake({ p1: ok('c1') });
    const revoked = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth({ revokedAt: '2026-12-10T11:00:00Z' }), items: [item('p1')], adapter: g.adapter, now: () => T0 });
    expect(g.calls).toEqual([]);
    expect(revoked[0]).toMatchObject({ reason: 'revoked' });
  });
  it('respects the action limit including earlier use', async () => {
    const f = fake({ p1: ok('c1'), p2: ok('c2') });
    const r = await runBatch({ policies: async () => ({rules:[],facts:[]}), auth: auth({ maxActions: 2 }), alreadyUsed: 1, items: [item('p1'), item('p2')], adapter: f.adapter, now: () => T0 });
    expect(r.map(x => x.outcome)).toEqual(['confirmed', 'skipped']);
    expect((r[1] as { reason: string }).reason).toBe('limit_reached');
  });
});
