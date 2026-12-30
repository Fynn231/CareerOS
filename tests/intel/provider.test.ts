import { describe, expect, it } from 'vitest';
import * as intel from '../../lib/intel';
import { intelRegistry, runIntel } from '../../lib/intel/provider';
import type { IntelProvider, IntelRequest, IntelResult } from '../../lib/intel/contract';
import { NOW, interviewPrepInput } from '../fixtures/intel';

const req = (over: Partial<IntelRequest> = {}): IntelRequest => ({ kind: 'interview_prep', input: interviewPrepInput, maxChars: 20_000, ...over });
const fake = (id: string, run: IntelProvider['run'], offline = true): IntelProvider => ({ id, offline, run });
const out = (output: unknown): IntelResult => ({ ok: true, providerId: 'x', output });

describe('intel provider registry', () => {
  it('runs interview prep and writing review through the offline provider with the same result as a direct call', async () => {
    const r = await runIntel('offline-deterministic', req());
    expect(r).toEqual({ ok: true, providerId: 'offline-deterministic', output: JSON.parse(JSON.stringify(intel.buildInterviewPrep(interviewPrepInput))) });
    const w = await runIntel('offline-deterministic', { kind: 'writing_review', maxChars: 20_000, input: { text: 'x', employer: 'e', role: 'r', posting: '', resume: '', known: { statements: [], tools: [], credentials: [] }, otherEmployers: [], now: NOW } });
    expect(w.ok).toBe(true);
  });

  it('declines fit review instead of pretending', async () => {
    const r = await runIntel('offline-deterministic', req({ kind: 'fit_review' }));
    expect(r).toMatchObject({ ok: false, code: 'unavailable' });
  });

  it('fails closed on unknown providers, bad kinds and bad limits', async () => {
    expect(await runIntel('offline-nope', req())).toMatchObject({ ok: false, code: 'unavailable' });
    expect(await runIntel('offline-deterministic', req({ kind: 'send_email' as never }))).toMatchObject({ ok: false, code: 'invalid_input' });
    for (const maxChars of [0, -1, 1.5, Number.NaN, 200_001]) expect(await runIntel('offline-deterministic', req({ maxChars }))).toMatchObject({ ok: false, code: 'invalid_input' });
    expect(await runIntel('offline-deterministic', null as never)).toMatchObject({ ok: false, code: 'invalid_input' });
  });

  it('rejects input over the size limit and input that is not plain data', async () => {
    expect(await runIntel('offline-deterministic', req({ maxChars: 50 }))).toMatchObject({ ok: false, code: 'invalid_input' });
    const cyc: Record<string, unknown> = {}; cyc.self = cyc;
    expect(await runIntel('offline-deterministic', req({ input: cyc }))).toMatchObject({ ok: false, code: 'invalid_input' });
  });

  it('refuses to register anything that is not an offline provider with an offline- id', () => {
    const ok = async () => out({});
    expect(() => intelRegistry([fake('offline-a', ok, false)])).toThrow();
    expect(() => intelRegistry([fake('remote-model', ok)])).toThrow();
    expect(() => intelRegistry([fake('offline-A', ok)])).toThrow();
    expect(() => intelRegistry([fake('offline-a', ok), fake('offline-a', ok)])).toThrow();
    expect(() => intelRegistry([null as never])).toThrow();
    expect(() => intelRegistry([{ id: 'offline-a', offline: true } as never])).toThrow();
  });

  it('turns a throwing provider into unavailable and bad output into invalid_output', async () => {
    const reg = intelRegistry([
      fake('offline-throws', async () => { throw new Error('secret detail'); }),
      fake('offline-null', async () => null as never),
      fake('offline-string', async () => out('hello')),
      fake('offline-array', async () => out([1])),
      fake('offline-big', async () => out({ x: 'a'.repeat(500_001) })),
      fake('offline-fn', async () => out({ f: () => 1, ok: true })),
      fake('offline-undefined', async () => out(undefined)),
      fake('offline-declines', async () => ({ ok: false, code: 'weird' as never, message: 'no' })),
    ]);
    const r = await reg('offline-throws', req());
    expect(r).toMatchObject({ ok: false, code: 'unavailable' });
    expect(JSON.stringify(r)).not.toContain('secret');
    for (const id of ['offline-null', 'offline-string', 'offline-array', 'offline-big', 'offline-undefined']) expect(await reg(id, req())).toMatchObject({ ok: false, code: 'invalid_output' });
    expect(await reg('offline-declines', req())).toMatchObject({ ok: false, code: 'unavailable' });
    const f = await reg('offline-fn', req());
    expect(f).toEqual({ ok: true, providerId: 'offline-fn', output: { ok: true } });
  });

  it('returns a copy so the provider cannot share references with the caller', async () => {
    const shared = { a: { b: 1 } };
    const reg = intelRegistry([fake('offline-share', async () => out(shared))]);
    const r = await reg('offline-share', req());
    expect(r.ok && r.output).toEqual(shared);
    expect(r.ok && r.output).not.toBe(shared);
  });
});

describe('public index', () => {
  it('exports every engine function and the contract constants', () => {
    for (const name of ['evaluateRelease', 'validateReviewRecord', 'rankOpportunities', 'conversionFunnel', 'scoreWriting', 'checkNetworkingDraft', 'buildInterviewPrep', 'runIntel', 'intelRegistry'] as const) {
      expect(typeof intel[name]).toBe('function');
    }
    expect(intel.CONTRACT_VERSION).toBe(1);
    expect(intel.MIN_COHORT).toBe(10);
  });
});
