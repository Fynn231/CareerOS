import { describe, expect, it } from 'vitest';
import {
  countApplications, deriveStatus, matchApplication, rankToday,
  type ApplicationRecord, type RecordEvent,
} from './application-records';

const app = (over: Partial<ApplicationRecord> & { id: string }): ApplicationRecord => ({
  employer: 'Harbor County IT', title: 'Help Desk Analyst', requisitionId: null, canonicalUrl: null,
  selectedResumeId: 'doc1', location: null, track: 'main', stage: 'saved', discoverySource: null, discoveryJobId: null, ...over,
});
const ev = (over: Partial<RecordEvent> & { applicationId: string; kind: RecordEvent['kind'] }): RecordEvent => ({
  resumeDocumentId: 'doc1', occurredAt: '2026-12-08T15:00:00Z', dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: null, ...over,
});

describe('matchApplication', () => {
  const existing = [app({ id: 'a1', requisitionId: 'REQ-1042' })];

  it('matches the same employer and requisition exactly, ignoring case, spacing and legal suffixes', () => {
    const r = matchApplication({ employer: 'harbor county it, inc.', title: 'x', requisitionId: ' req-1042 ' }, existing);
    expect(r).toMatchObject({ kind: 'exact', id: 'a1' });
  });
  it('keeps different requisitions at the same employer distinct, even with the same title', () => {
    expect(matchApplication({ employer: 'Harbor County IT', title: 'Help Desk Analyst', requisitionId: 'REQ-1043' }, existing)).toEqual({ kind: 'new' });
  });
  it('matches the same discovery identity exactly', () => {
    const e = [app({ id: 'd1', employer: 'Other', title: 'Other', discoverySource: 'greenhouse:figma', discoveryJobId: '123' })];
    expect(matchApplication({ employer: 'Figma', title: 'Role', discoverySource: 'greenhouse:figma', discoveryJobId: '123' }, e)).toMatchObject({ kind: 'exact', id: 'd1' });
  });
  it('sends same employer and title to review when either side lacks a requisition', () => {
    const r = matchApplication({ employer: 'Harbor County IT', title: 'help desk analyst' }, existing);
    expect(r).toMatchObject({ kind: 'review', ids: ['a1'] });
  });
  it('treats an unrelated employer as new', () => {
    expect(matchApplication({ employer: 'Northwind Robotics', title: 'Help Desk Analyst' }, existing)).toEqual({ kind: 'new' });
  });
});

describe('deriveStatus and countApplications', () => {
  it('counts an application once after a receipt, however many receipts exist', () => {
    const apps = [app({ id: 'a1', stage: 'applied' })];
    const events = [
      ev({ applicationId: 'a1', kind: 'portal_confirmation', dedupeKey: 'c1' }),
      ev({ applicationId: 'a1', kind: 'employer_receipt', dedupeKey: 'm1' }),
      ev({ applicationId: 'a1', kind: 'employer_receipt', dedupeKey: 'm1' }),
    ];
    expect(deriveStatus(apps[0], events)).toBe('confirmed');
    expect(countApplications(apps, events).confirmed).toBe(1);
  });
  it('treats applied without evidence as pending confirmation, never confirmed or failed', () => {
    const a = app({ id: 'a1', stage: 'applied' });
    expect(deriveStatus(a, [])).toBe('pending_confirmation');
    const c = countApplications([a], []);
    expect(c).toMatchObject({ confirmed: 0, pendingConfirmation: 1 });
  });
  it('keeps side-income applications out of the main counts', () => {
    const apps = [app({ id: 's1', track: 'side_income', stage: 'applied' }), app({ id: 'm1', stage: 'applied' })];
    const events = [ev({ applicationId: 's1', kind: 'portal_confirmation' }), ev({ applicationId: 'm1', kind: 'portal_confirmation' })];
    const c = countApplications(apps, events);
    expect(c.confirmed).toBe(1);
    expect(c.sideIncomeConfirmed).toBe(1);
  });
  it('derives ready, authorized and blocked states and returns to active when a blocker resolves', () => {
    const a = app({ id: 'a1' });
    expect(deriveStatus(a, [])).toBe('not_started');
    expect(deriveStatus(a, [ev({ applicationId: 'a1', kind: 'prepared' })])).toBe('ready');
    expect(deriveStatus(a, [ev({ applicationId: 'a1', kind: 'prepared' }), ev({ applicationId: 'a1', kind: 'authorized', occurredAt: '2026-12-08T16:00:00Z' })])).toBe('authorized');
    const opened = ev({ applicationId: 'a1', kind: 'blocker_opened', occurredAt: '2026-12-08T17:00:00Z' });
    expect(deriveStatus(a, [ev({ applicationId: 'a1', kind: 'prepared' }), opened])).toBe('blocked');
    const resolved = ev({ applicationId: 'a1', kind: 'blocker_resolved', occurredAt: '2026-12-08T18:00:00Z' });
    expect(deriveStatus(a, [ev({ applicationId: 'a1', kind: 'prepared' }), opened, resolved])).toBe('ready');
  });
});

describe('rankToday', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  it('puts an assessment due tomorrow ahead of new leads and shows the deadline in its own timezone', () => {
    const apps = [app({ id: 'n1', employer: 'Northwind Robotics', title: 'Junior QA Analyst', stage: 'screening' })];
    const events = [ev({ applicationId: 'n1', kind: 'assessment_invite', deadlineAt: '2026-12-10T23:00:00Z', deadlineTz: 'America/Chicago' })];
    const leads = [{ id: 'l1', employer: 'Lead One', title: 'Strong fit role' }, { id: 'l2', employer: 'Lead Two', title: 'Another role' }];
    const r = rankToday({ apps, events, leads, now });
    expect(r.next).toMatchObject({ kind: 'assessment', applicationId: 'n1' });
    expect(r.next?.deadlineLabel).toMatch(/5:00\s?PM/);
    expect(r.queue.map(c => c.kind)).toEqual(['assessment', 'lead', 'lead']);
  });
  it('says no deadline stated instead of guessing, and sorts dated invites first', () => {
    const apps = [app({ id: 'x', employer: 'NoDate Co' }), app({ id: 'y', employer: 'Dated Co' })];
    const events = [
      ev({ applicationId: 'x', kind: 'interview_invite' }),
      ev({ applicationId: 'y', kind: 'assessment_invite', deadlineAt: '2026-12-12T15:00:00Z', deadlineTz: 'America/New_York' }),
    ];
    const r = rankToday({ apps, events, leads: [], now });
    expect(r.queue.map(c => c.applicationId)).toEqual(['y', 'x']);
    expect(r.queue[1].deadlineLabel).toBe('No deadline stated');
  });
  it('does not guess when a deadline has no valid timezone', () => {
    const apps = [app({ id: 'x' })];
    const events = [ev({ applicationId: 'x', kind: 'assessment_invite', deadlineAt: '2026-12-12T15:00:00Z', deadlineTz: null })];
    expect(rankToday({ apps, events, leads: [], now }).next?.deadlineLabel).toBe('Deadline timezone missing');
  });
  it('ranks recruiter replies above ready applications above leads, and skips completed items', () => {
    const apps = [app({ id: 'r1' }), app({ id: 'p1' }), app({ id: 'done' })];
    const events = [
      ev({ applicationId: 'r1', kind: 'recruiter_reply' }),
      ev({ applicationId: 'p1', kind: 'prepared' }),
      ev({ applicationId: 'done', kind: 'recruiter_reply', completedAt: '2026-12-09T10:00:00Z' }),
    ];
    const r = rankToday({ apps, events, leads: [{ id: 'l', employer: 'L', title: 'T' }], now });
    expect(r.queue.map(c => c.kind)).toEqual(['recruiter_reply', 'ready', 'lead']);
  });
  it('lists a blocked application with its detail while the rest of the queue stays available', () => {
    const apps = [app({ id: 'b', employer: 'Meridian Biologics', title: 'IT Systems Analyst' }), app({ id: 'p' })];
    const events = [
      ev({ applicationId: 'b', kind: 'prepared' }),
      ev({ applicationId: 'b', kind: 'blocker_opened', occurredAt: '2026-12-08T17:00:00Z', detail: { issue: 'Email verification code needed', tried: 'Completed form to final step', saved: 'Draft kept in portal', nextAction: 'Enter the code sent to the applicant', group: 'verification' } }),
      ev({ applicationId: 'p', kind: 'prepared' }),
    ];
    const r = rankToday({ apps, events, leads: [], now });
    expect(r.blocked).toHaveLength(1);
    expect(r.blocked[0]).toMatchObject({ applicationId: 'b', issue: 'Email verification code needed', nextAction: 'Enter the code sent to the applicant', group: 'verification' });
    expect(r.queue.map(c => c.applicationId)).toEqual(['p']);
  });
});

it('requires the latest prepared ID, even with equal labels, historical authorizations or a deleted file', () => {
  const old = ev({applicationId:'a',kind:'prepared',resumeVersion:'Same label'});
  const latest = ev({...old,kind:'prepared',resumeVersion:'Same label',resumeDocumentId:'doc2',occurredAt:'2026-12-09T15:00:00Z'});
  const events = [latest,old,ev({applicationId:'a',kind:'authorized'})];
  for (const selectedResumeId of [null, undefined, 'doc1']) {
    const a = app({id:'a',selectedResumeId});
    expect(deriveStatus(a,events)).toBe('review_resume');
    expect(countApplications([a],events).ready).toBe(0);
    expect(rankToday({apps:[a],events,leads:[],now:new Date()}).queue).toEqual([]);
  }
  expect(deriveStatus(app({id:'a',selectedResumeId:'doc2'}),events)).toBe('ready');
});

it('holds preparation without dropping the job’s live assessment or another job’s Ready card',()=>{
  const apps = [app({id:'a',policyReason:'Check the schedule (v2)'}),app({id:'b'})];
  const events = [ev({applicationId:'a',kind:'prepared'}),ev({applicationId:'b',kind:'prepared'}),
    ev({applicationId:'a',kind:'assessment_invite'})];
  const result=rankToday({apps,events,leads:[],now:new Date()});
  expect(result.blocked).toMatchObject([{applicationId:'a',group:'policy',issue:'Check the schedule (v2)'}]);
  expect(result.queue.map(c=>[c.applicationId,c.kind])).toEqual([['a','assessment'],['b','ready']]);
  expect(countApplications(apps,events)).toMatchObject({blocked:1,ready:1});
});
