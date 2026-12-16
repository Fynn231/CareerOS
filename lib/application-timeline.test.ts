import { describe, expect, it } from 'vitest';
import { buildTimeline } from './application-timeline';
import type { ApplicationRecord, RecordEvent } from './application-records';

const app = (over: Partial<ApplicationRecord> = {}): ApplicationRecord => ({ id: 'a', employer: 'Acme', title: 'Analyst', requisitionId: null,
  canonicalUrl: null, location: null, track: 'main', stage: 'applied', discoverySource: null, discoveryJobId: null, ...over });
const ev = (over: Partial<RecordEvent>): RecordEvent => ({ applicationId: 'a', kind: 'prepared', occurredAt: '2026-12-01T12:00:00Z',
  dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null, ...over });

describe('buildTimeline', () => {
  it('lists this application\'s events newest first and ignores others', () => {
    const t = buildTimeline(app(), [ev({}), ev({ kind: 'recruiter_reply', occurredAt: '2026-12-05T12:00:00Z' }), ev({ applicationId: 'other', kind: 'offer' })]);
    expect(t.entries.map(e => e.label)).toEqual(['Recruiter reply', 'Prepared']);
    expect(t.entries[0].date).toBe('Dec 5, 2026');
  });
  it('says pending confirmation, never confirmed, without a receipt', () => {
    expect(buildTimeline(app(), []).nextStep).toContain('no receipt yet');
    expect(buildTimeline(app(), []).status).toBe('pending_confirmation');
    expect(buildTimeline(app(), [ev({ kind: 'employer_receipt' })]).status).toBe('confirmed');
  });
  it('puts the open deadline, in its own timezone, as the next step', () => {
    const t = buildTimeline(app({ stage: 'screening' }), [ev({ kind: 'assessment_invite', deadlineAt: '2026-12-10T23:00:00Z', deadlineTz: 'America/Chicago' })]);
    expect(t.nextStep).toContain('Assessment invite');
    expect(t.nextStep).toContain('CST');
    expect(buildTimeline(app({ stage: 'screening' }), [ev({ kind: 'assessment_invite', deadlineAt: '2026-12-10T23:00:00Z', deadlineTz: 'America/Chicago', completedAt: '2026-12-09T00:00:00Z' })]).nextStep).not.toContain('Assessment invite:');
  });
  it('shows a blocker with its exact next action, and nothing after it is resolved', () => {
    const blocked = [ev({ kind: 'blocker_opened', detail: { issue: 'Email code needed', nextAction: 'Enter the code', tried: 'Resent' } })];
    const t = buildTimeline(app(), blocked);
    expect(t.status).toBe('blocked');
    expect(t.nextStep).toBe('Blocked: Email code needed. Next: Enter the code.');
    expect(t.entries[0].details).toContain('Tried: Resent');
    expect(buildTimeline(app(), [...blocked, ev({ kind: 'blocker_resolved', occurredAt: '2026-12-02T12:00:00Z' })]).status).not.toBe('blocked');
  });
  it('hides import-derived references but shows a person\'s own', () => {
    const t = buildTimeline(app(), [ev({ dedupeKey: 'import:abc' }), ev({ kind: 'offer', dedupeKey: 'msg-9' })]);
    expect(t.entries.flatMap(e => e.details)).toEqual(['Reference: msg-9']);
  });
});
