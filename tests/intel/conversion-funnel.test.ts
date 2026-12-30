import { describe, expect, it } from 'vitest';
import { conversionFunnel } from '../../lib/intel/analytics/conversion-funnel';
import { MIN_COHORT } from '../../lib/intel/contract';
import type { ApplicationRecord, EventKind, RecordEvent } from '../../lib/application-records';
import { NOW } from '../fixtures/intel';

const app = (id: string, over: Partial<ApplicationRecord> = {}): ApplicationRecord => ({
  id, employer: 'Fictional Co', title: 'Data Analyst', requisitionId: null, canonicalUrl: null, location: null,
  track: 'main', stage: 'applied', discoverySource: null, discoveryJobId: null, ...over,
});
const ev = (applicationId: string, kind: EventKind, over: Partial<RecordEvent> = {}): RecordEvent => ({
  applicationId, kind, occurredAt: '2026-12-01T10:00:00Z', dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null, ...over,
});
const receipt = (id: string, version?: string, doc?: string) =>
  ev(id, 'employer_receipt', { resumeVersion: version ?? null, resumeDocumentId: doc ?? null });

/** n confirmed applications on one résumé version; the first `interviews` of them reach an interview. */
function cohort(prefix: string, n: number, interviews: number, version = 'v1') {
  const apps: ApplicationRecord[] = []; const events: RecordEvent[] = [];
  for (let i = 0; i < n; i++) {
    const id = `${prefix}${i}`; apps.push(app(id)); events.push(receipt(id, version));
    if (i < interviews) events.push(ev(id, 'interview_invite'));
  }
  return { apps, events };
}
const join = (...parts: { apps: ApplicationRecord[]; events: RecordEvent[] }[]) =>
  ({ apps: parts.flatMap(p => p.apps), events: parts.flatMap(p => p.events) });

describe('conversionFunnel', () => {
  it('counts only confirmed main-track applications', () => {
    const apps = [app('a'), app('b'), app('c', { track: 'side_income' }), app('d')];
    const events = [receipt('a'), ev('b', 'prepared'), receipt('c'), ev('d', 'portal_confirmation'), ev('b', 'interview_invite')];
    const r = conversionFunnel(events, apps, NOW);
    expect(r.cohort).toBe(2);
  });

  it('suppresses every rate below the minimum cohort but still shows counts', () => {
    const { apps, events } = cohort('a', MIN_COHORT - 1, 3);
    const r = conversionFunnel(events, apps, NOW);
    expect(r.cohort).toBe(MIN_COHORT - 1);
    const interview = r.steps.find(s => s.to === 'interview')!;
    expect(interview).toMatchObject({ entered: 9, advanced: 3, rate: null, suppressed: true });
    expect(r.versions[0]).toMatchObject({ confirmed: 9, advanced: 3, rate: null, suppressed: true });
  });

  it('reports a rate with its numerator and denominator at the minimum cohort', () => {
    const { apps, events } = cohort('a', MIN_COHORT, 3);
    const r = conversionFunnel(events, apps, NOW);
    expect(r.steps.find(s => s.to === 'interview')).toMatchObject({ entered: 10, advanced: 3, rate: 30, suppressed: false });
    expect(r.versions[0]).toMatchObject({ confirmed: 10, advanced: 3, rate: 30, suppressed: false });
  });

  it('uses assessment, interview and offer evidence and ignores recruiter replies and rejections', () => {
    const { apps, events } = cohort('a', 10, 0);
    events.push(ev('a0', 'assessment_invite'), ev('a1', 'recruiter_reply'), ev('a2', 'rejection'), ev('a3', 'offer'));
    const r = conversionFunnel(events, apps, NOW);
    expect(r.steps.map(s => [s.to, s.advanced])).toEqual([['screening', 1], ['interview', 0], ['offer', 1]]);
  });

  it('counts an application once however many matching events it has', () => {
    const { apps, events } = cohort('a', 10, 0);
    events.push(ev('a0', 'interview_invite'), ev('a0', 'interview_invite', { occurredAt: '2026-12-02T10:00:00Z' }));
    expect(conversionFunnel(events, apps, NOW).steps.find(s => s.to === 'interview')!.advanced).toBe(1);
  });

  it('ignores future-dated and unusable events, and says so', () => {
    const { apps, events } = cohort('a', 10, 0);
    events.push(ev('a0', 'interview_invite', { occurredAt: '2027-06-01T10:00:00Z' }), ev('a1', 'interview_invite', { occurredAt: 'soon' }), ev('a2', 'offer', { occurredAt: '2026-02-31T10:00:00Z' }));
    const r = conversionFunnel(events, apps, NOW);
    expect(r.steps.find(s => s.to === 'interview')!.advanced).toBe(0);
    expect(r.findings.map(f => f.code)).toEqual(['events_ignored']);
  });

  it('does not let a future receipt confirm an application', () => {
    const r = conversionFunnel([ev('a', 'employer_receipt', { occurredAt: '2027-06-01T10:00:00Z' })], [app('a')], NOW);
    expect(r.cohort).toBe(0);
  });

  it('ignores duplicate application records and reports them', () => {
    const r = conversionFunnel([receipt('a')], [app('a'), app('a')], NOW);
    expect(r.cohort).toBe(1);
    expect(r.findings.map(f => f.code)).toEqual(['duplicate_applications']);
  });

  it('keeps unknown and conflicting attribution as separate, never rated rows', () => {
    const base = cohort('a', 12, 4);
    const apps = [...base.apps, app('u1'), app('c1')];
    const events = [...base.events, receipt('u1'), receipt('c1', 'v1'), ev('c1', 'employer_receipt', { resumeVersion: 'v2', occurredAt: '2026-12-02T10:00:00Z' })];
    const r = conversionFunnel(events, apps, NOW);
    const by = (a: string) => r.versions.find(v => v.attribution === a)!;
    expect(by('unknown')).toMatchObject({ versionId: null, confirmed: 1, rate: null, suppressed: true });
    expect(by('conflicting')).toMatchObject({ versionId: null, confirmed: 1, rate: null, suppressed: true });
    expect(by('attributed')).toMatchObject({ versionId: 'label:v1', confirmed: 12, rate: 33 });
    expect(r.cohort).toBe(14);
  });

  it('prefers the file id over a label and keeps different files separate', () => {
    const apps = [app('a'), app('b')];
    const events = [receipt('a', 'Analyst', 'doc-1'), receipt('b', 'Analyst', 'doc-2')];
    const r = conversionFunnel(events, apps, NOW);
    expect(r.versions.map(v => v.versionId).sort()).toEqual(['file:doc-1', 'file:doc-2']);
  });

  it('never allows a version comparison from a small difference', () => {
    const { apps, events } = join(cohort('a', 12, 3, 'v1'), cohort('b', 10, 3, 'v2'));
    const r = conversionFunnel(events, apps, NOW);
    expect(r.versions.every(v => !v.suppressed)).toBe(true);
    expect(r.versionComparisonAllowed).toBe(false);
  });

  it('allows a comparison only when the evidence clearly separates the versions', () => {
    const clear = join(cohort('a', 40, 36, 'v1'), cohort('b', 40, 4, 'v2'));
    expect(conversionFunnel(clear.events, clear.apps, NOW).versionComparisonAllowed).toBe(true);
    const close = join(cohort('a', 40, 20, 'v1'), cohort('b', 40, 14, 'v2'));
    expect(conversionFunnel(close.events, close.apps, NOW).versionComparisonAllowed).toBe(false);
  });

  it('refuses a comparison when only one version is rated or one is suppressed', () => {
    const one = join(cohort('a', 40, 36, 'v1'), cohort('b', 5, 0, 'v2'));
    expect(conversionFunnel(one.events, one.apps, NOW).versionComparisonAllowed).toBe(false);
  });

  it('is deterministic, order independent and does not mutate input', () => {
    const { apps, events } = join(cohort('a', 12, 3, 'v1'), cohort('b', 11, 5, 'v2'));
    const snapshot = JSON.stringify({ apps, events });
    const a = conversionFunnel(events, apps, NOW);
    const b = conversionFunnel([...events].reverse(), [...apps].reverse(), NOW);
    expect(b).toEqual(a);
    expect(JSON.stringify({ apps, events })).toBe(snapshot);
  });

  it('returns an empty summary with a block finding for an invalid clock, and tolerates bad input', () => {
    const r = conversionFunnel([], [], 'today');
    expect(r).toMatchObject({ cohort: 0, steps: [], versions: [], versionComparisonAllowed: false });
    expect(r.findings[0]).toMatchObject({ code: 'invalid_now', severity: 'block' });
    expect(conversionFunnel(null as never, undefined as never, NOW)).toMatchObject({ cohort: 0, steps: [] });
    expect(conversionFunnel([null as never, { applicationId: 5 } as never], [null as never, { id: 7 } as never], NOW).cohort).toBe(0);
  });

  it('has no steps when nothing is confirmed', () => {
    expect(conversionFunnel([], [app('a')], NOW).steps).toEqual([]);
  });
});
