import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { importDeadline, parseImport } from './application-import';
import { planImport } from './import-plan';
import type { ApplicationRecord, RecordEvent } from './application-records';

const rows = (csv: string) => parseImport(csv, 'csv').rows;
const head = 'employer,title,requisition_id,status,evidence_kind,evidence_date,evidence_id,resume_version,blocker,next_action,deadline,deadline_tz\n';
const fixture = readFileSync(path.join(__dirname, '../tests/fixtures/anonymized-applications.csv'), 'utf8')
  .split('\n').filter(l => !l.startsWith('Lakeshore Health Inc.')).join('\n');
const now = new Date('2026-12-12T15:00:00Z');
const counter = () => { let n = 0; return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`; };
const plan = (csv: string, apps: ApplicationRecord[] = [], events: RecordEvent[] = []) => planImport(rows(csv), apps, events, 'owner', now, counter());

const asExisting = (p: Extract<ReturnType<typeof plan>, { ok: true }>) => ({
  apps: p.applications.map(a => ({ id: a.id, employer: a.company, title: a.role, requisitionId: a.requisition_id, canonicalUrl: a.canonical_url,
    location: null, track: a.track as 'main', stage: a.stage, discoverySource: null, discoveryJobId: null })),
  events: p.events.map(e => ({ applicationId: e.application_id, kind: e.kind, occurredAt: e.occurred_at, dedupeKey: e.dedupe_key,
    deadlineAt: e.deadline_at, deadlineTz: e.deadline_tz, completedAt: null, detail: e.detail })),
});

describe('planImport', () => {
  it('plans applications once and events with owner, source and the stated deadline timezone', () => {
    const p = plan(fixture);
    if (!p.ok) throw new Error(p.error);
    expect(p.applications).toHaveLength(6);
    expect(p.applications.every(a => a.owner_id === 'owner')).toBe(true);
    expect(p.events.every(e => e.source === 'import' && e.dedupe_key.length <= 200)).toBe(true);
    const invite = p.events.find(e => e.kind === 'assessment_invite')!;
    expect(invite).toMatchObject({ deadline_at: '2026-12-10T23:00:00.000Z', deadline_tz: 'America/Chicago' });
    expect(p.events.filter(e => e.application_id === p.applications[0].id && e.kind !== 'prepared')).toHaveLength(1);
  });
  it('adds nothing when the same list is saved again', () => {
    const first = plan(fixture);
    if (!first.ok) throw new Error(first.error);
    const saved = asExisting(first);
    const again = plan(fixture.split('\n').filter(l => !l.startsWith('Lakeshore')).join('\n'), saved.apps, saved.events);
    if (!again.ok) throw new Error(again.error);
    expect(again.applications).toEqual([]);
    expect(again.events).toEqual([]);
  });
  it('saves nothing when any row is invalid or needs review', () => {
    expect(plan(`${head}Acme,Analyst,,saved,,,,,,,,\nAcme Inc.,Analyst,,saved,,,,,,,,\n`)).toMatchObject({ ok: false });
    expect(plan(`${head},Analyst,,saved,,,,,,,,\n`)).toMatchObject({ ok: false });
  });
  it('refuses a reference reused across two applications', () => {
    const p = plan(`${head}Acme,Analyst,A-1,applied,recruiter_reply,,ref-1,,,,,\nBeta,Analyst,B-1,applied,recruiter_reply,,ref-1,,,,,\n`);
    expect(p).toMatchObject({ ok: false, error: expect.stringContaining('ref-1') });
  });
});

describe('import validation that matches the database', () => {
  const bad = (line: string) => plan(head + line).preview.rows[0];
  it.each([
    ['Acme,Analyst,,saved,authorized,,,,,,,', 'cannot be imported'],
    ['Acme,Analyst,,saved,,,,,,,2026-12-10T17:00,America/Chicago', 'invite'],
    ['Acme,Analyst,,saved,assessment_invite,,,,,,2026-03-08T02:30,America/Chicago', 'happens once'],
    ['Acme,Analyst,,saved,,2026-02-30,,,,,,', 'evidence date'],
    [`${'x'.repeat(121)},Analyst,,saved,,,,,,,,`, 'longer than'],
  ])('rejects %s', (line, reason) => {
    expect(bad(`${line}\n`)).toMatchObject({ label: 'invalid', reason: expect.stringMatching(new RegExp(reason, 'i')) });
  });
  it('honours an explicit offset without needing conversion', () => {
    expect(importDeadline({ deadline: '2026-12-10T17:00:00-06:00', deadline_tz: 'America/Chicago' })).toBe('2026-12-10T23:00:00.000Z');
  });
});

describe('review findings', () => {
  it('keeps unrelated non-Latin and suffix-only employer names apart', () => {
    const p = plan(`${head}任天堂,Analyst,A-1,saved,,,,,,,,\nЯндекс,Analyst,A-1,saved,,,,,,,,\nCo.,Analyst,A-1,saved,,,,,,,,\n&,Analyst,A-1,saved,,,,,,,,\n`);
    if (!p.ok) throw new Error(p.error);
    expect(p.applications).toHaveLength(4);
  });
  it('refuses one reference standing for two different events instead of dropping one', () => {
    expect(plan(`${head}Acme,Analyst,A-1,applied,recruiter_reply,,m1,,,,,\nAcme,Analyst,A-1,applied,interview_invite,,m1,,,,2026-12-20T10:00,America/Chicago\n`))
      .toMatchObject({ ok: false, error: expect.stringContaining('different event') });
    const first = plan(`${head}Acme,Analyst,A-1,screening,interview_invite,,m2,,,,2026-12-20T10:00,America/Chicago\n`);
    if (!first.ok) throw new Error(first.error);
    const saved = asExisting(first);
    expect(plan(`${head}Acme,Analyst,A-1,screening,interview_invite,,m2,,,,2026-12-21T10:00,America/Chicago\n`, saved.apps, saved.events)).toMatchObject({ ok: false });
  });
  it('says when a status change is not applied to an existing record', () => {
    const first = plan(`${head}Acme,Analyst,A-1,applied,,,,,,,,\n`);
    if (!first.ok) throw new Error(first.error);
    const saved = asExisting(first);
    const again = plan(`${head}Acme,Analyst,A-1,interview,,,,,,,,\n`, saved.apps, saved.events);
    expect(again.preview.summary.notApplied).toBe(1);
    expect(again.preview.rows[0].reason).toContain('Not applied to the existing record: status');
  });
  it('trims JSON values, rejects impossible offset dates, and saves the prepared record the preview counts', () => {
    expect(parseImport('[{"employer":" A ","title":"B","evidence_id":"   "}]', 'json').rows[0]).toMatchObject({ employer: 'A', evidence_id: '' });
    expect(importDeadline({ deadline: '2026-02-30T10:00Z' })).toBeNull();
    const p = plan(`${head}Acme,Analyst,A-1,saved,recruiter_reply,,,RT v1,,,,\n`);
    if (!p.ok) throw new Error(p.error);
    expect(p.events.map(e => e.kind).sort()).toEqual(['prepared', 'recruiter_reply']);
  });
});
