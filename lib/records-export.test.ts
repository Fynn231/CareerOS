import { describe, expect, it } from 'vitest';
import { parseImport, previewImport } from './application-import';
import { planImport } from './import-plan';
import { csvCell, exportRecordsCsv } from './records-export';
import type { ApplicationRecord, RecordEvent } from './application-records';

const app = (over: Partial<ApplicationRecord>): ApplicationRecord => ({ id: 'a', employer: 'Acme', title: 'Analyst', requisitionId: 'R-1',
  canonicalUrl: null, location: null, track: 'main', stage: 'applied', discoverySource: null, discoveryJobId: null, ...over });
const ev = (over: Partial<RecordEvent>): RecordEvent => ({ applicationId: 'a', kind: 'employer_receipt', occurredAt: '2026-12-01T12:00:00.000Z',
  dedupeKey: 'msg-1', deadlineAt: null, deadlineTz: null, completedAt: null, detail: null, ...over });

describe('csvCell', () => {
  it('quotes, escapes and defuses spreadsheet formulas', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+1 555')).toBe("'+1 555");
    expect(csvCell('plain')).toBe('plain');
  });
});

describe('exportRecordsCsv', () => {
  const apps = [app({}), app({ id: 'b', employer: 'Beta, Inc.', title: 'Tech', requisitionId: 'B-9', stage: 'screening' }), app({ id: 'c', employer: 'Cora', title: 'Lead', requisitionId: 'C-3', stage: 'saved' })];
  const events = [
    ev({}),
    ev({ applicationId: 'b', kind: 'assessment_invite', dedupeKey: 'inv-1', deadlineAt: '2026-12-10T23:00:00.000Z', deadlineTz: 'America/Chicago' }),
    ev({ applicationId: 'c', kind: 'blocker_opened', dedupeKey: null, detail: { issue: 'Needs email code', nextAction: 'Enter code' } }),
    ev({ applicationId: 'c', kind: 'authorized', dedupeKey: null }),
  ];
  const csv = exportRecordsCsv(apps, events);

  it('has one header, one row per event, and a blocker on its application', () => {
    const rows = parseImport(csv, 'csv').rows;
    expect(rows).toHaveLength(3);
    expect(rows[1]).toMatchObject({ employer: 'Beta, Inc.', evidence_kind: 'assessment_invite', deadline: '2026-12-10T23:00:00.000Z', deadline_tz: 'America/Chicago' });
    expect(rows[2]).toMatchObject({ employer: 'Cora', blocker: 'Needs email code', next_action: 'Enter code', evidence_kind: '' });
  });
  it('round-trips: re-importing the export adds nothing new', () => {
    const first = planImport(parseImport(csv, 'csv').rows, [], [], 'owner');
    if (!first.ok) throw new Error(first.error);
    expect(first.applications).toHaveLength(3);
    const saved = {
      apps: first.applications.map(a => app({ id: a.id, employer: a.company, title: a.role, requisitionId: a.requisition_id, stage: a.stage })),
      events: first.events.map(e => ev({ applicationId: e.application_id, kind: e.kind, occurredAt: e.occurred_at, dedupeKey: e.dedupe_key, deadlineAt: e.deadline_at, deadlineTz: e.deadline_tz, detail: e.detail })),
    };
    const again = planImport(parseImport(exportRecordsCsv(saved.apps, saved.events), 'csv').rows, saved.apps, saved.events, 'owner');
    if (!again.ok) throw new Error(again.error);
    expect(again.applications).toEqual([]);
    expect(again.events).toEqual([]);
    expect(previewImport(parseImport(csv, 'csv').rows, [], []).summary.invalid).toBe(0);
  });
  it('re-imports a downloaded file that starts with a byte-order mark', () => {
    expect(parseImport(`\uFEFF${csv}`, 'csv').rows[0]).toMatchObject({ employer: 'Acme', requisition_id: 'R-1' });
  });
  it('lists an application with no events as one row', () => {
    expect(parseImport(exportRecordsCsv([app({})], []), 'csv').rows).toMatchObject([{ employer: 'Acme', status: 'applied', evidence_kind: '' }]);
  });
});

describe('messy data survives a round trip', () => {
  const apps = [
    app({ id: 'n1', employer: '-Acme', title: '=Analyst', requisitionId: null }),
    app({ id: 'n2', employer: 'Beta', title: 'Tech', requisitionId: null, stage: 'screening' }),
  ];
  const events = [
    ev({ applicationId: 'n1', kind: 'recruiter_reply', dedupeKey: null }),
    ev({ applicationId: 'n1', kind: 'interview_invite', dedupeKey: '-k1', deadlineAt: '2026-12-12T15:00:00.000Z', deadlineTz: 'America/Chicago', occurredAt: '2026-12-02T12:00:00.000Z' }),
    // A stored deadline the importer cannot take: wrong kind, and a timezone that is not a name.
    ev({ applicationId: 'n2', kind: 'recruiter_reply', dedupeKey: null, deadlineAt: '2026-12-12T15:00:00.000Z', deadlineTz: 'CST', occurredAt: '2026-12-03T12:00:00.000Z' }),
  ];
  const csv = exportRecordsCsv(apps, events);
  it('previews with nothing invalid or needing review, in a fresh account', () => {
    const p = planImport(parseImport(csv, 'csv').rows, [], [], 'owner');
    if (!p.ok) throw new Error(p.error);
    expect(p.applications.map(a => a.company)).toEqual(['-Acme', 'Beta']);
    expect(p.applications[0].role).toBe('=Analyst');
    expect(p.events.find(e => e.dedupe_key === '-k1')).toBeTruthy();
    expect(p.events).toHaveLength(3);
  });
  it('adds nothing when restored into the same account, including events with no reference', () => {
    const p = planImport(parseImport(csv, 'csv').rows, apps, events, 'owner');
    if (!p.ok) throw new Error(p.error);
    expect(p.applications).toEqual([]);
    expect(p.events).toEqual([]);
  });
});

describe('restoring a manual blocker into the same workspace', () => {
  const apps = [app({ stage: 'saved' })];
  const detail = { issue: 'Review title', nextAction: 'Check original listing', group: 'general' };
  const blocker = ev({ kind: 'blocker_opened', detail, dedupeKey: null });
  const rows = parseImport(exportRecordsCsv(apps, [blocker]), 'csv').rows;

  it.each([null, 'manual-ref'])('preserves the original detail without an extra event (reference %s)', dedupeKey => {
    const result = planImport(rows, apps, [{ ...blocker, dedupeKey }], 'owner');
    expect(result).toMatchObject({ ok: true, applications: [], events: [] });
  });

  it('does not lose an unrelated event in the same row', () => {
    const withInvite = [{ ...rows[0], evidence_kind: 'assessment_invite', evidence_id: 'invite-1' }];
    const result = planImport(withInvite, apps, [blocker], 'owner');
    if (!result.ok) throw new Error(result.error);
    expect(result.events.map(event => event.kind)).toEqual(['assessment_invite']);
  });

  it('flags conflicting instructions and resolved blockers for review before saving', () => {
    const changed = [{ ...rows[0], next_action: 'Another action' }];
    const resolved = ev({ kind: 'blocker_resolved', occurredAt: '2026-12-02T12:00:00Z' });
    expect(previewImport(changed, apps, [blocker]).summary.needsReview).toBe(1);
    expect(planImport(rows, apps, [blocker, resolved], 'owner').ok).toBe(false);
  });
});
