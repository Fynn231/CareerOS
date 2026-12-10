import { describe, expect, it } from 'vitest';
import { readEventInput } from './record-event-input';

const id = '11111111-1111-4111-8111-111111111111';
const form = (o: Record<string, string> = {}) => { const f = new FormData(); f.set('applicationId', id); f.set('kind', 'employer_receipt'); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

describe('readEventInput', () => {
  it('builds an owner-scoped manual insert', () => {
    const r = readEventInput(form({ dedupeKey: ' mail-1 ', resumeVersion: 'RT v2' }), 'owner');
    expect(r).toEqual({ ok: true, row: expect.objectContaining({ application_id: id, owner_id: 'owner', kind: 'employer_receipt', source: 'manual', dedupe_key: 'mail-1', resume_version_label: 'RT v2', deadline_at: null }) });
  });
  it('rejects bad ids, unknown or system kinds, duplicates and control characters', () => {
    expect(readEventInput(form({ applicationId: 'x' }), 'o').ok).toBe(false);
    for (const kind of ['prepared', 'authorized', 'nope', '']) expect(readEventInput(form({ kind }), 'o').ok).toBe(false);
    const dup = form(); dup.append('kind', 'offer');
    expect(readEventInput(dup, 'o').ok).toBe(false);
    expect(readEventInput(form({ dedupeKey: 'a\nb' }), 'o').ok).toBe(false);
    expect(readEventInput(form({ dedupeKey: 'x'.repeat(201) }), 'o').ok).toBe(false);
  });
  it('requires a real timezone with any deadline and never guesses one', () => {
    const base = { kind: 'assessment_invite', deadlineAt: '2026-12-10T17:00' };
    expect(readEventInput(form(base), 'o')).toMatchObject({ ok: false, error: expect.stringContaining('timezone') });
    expect(readEventInput(form({ ...base, deadlineTz: 'Mars/Base' }), 'o').ok).toBe(false);
    const ok = readEventInput(form({ ...base, deadlineTz: 'America/Chicago' }), 'o');
    expect(ok).toMatchObject({ ok: true, row: { deadline_tz: 'America/Chicago', deadline_at: '2026-12-10T23:00:00.000Z' } });
    expect(readEventInput(form({ kind: 'interview_invite', deadlineTz: 'America/Chicago' }), 'o')).toMatchObject({ ok: false, error: expect.stringContaining('Enter the deadline') });
    expect(readEventInput(form({ kind: 'interview_invite', deadlineAt: '2026-03-08T02:30', deadlineTz: 'America/Chicago' }), 'o')).toMatchObject({ ok: false, error: expect.stringContaining('does not exist') });
    expect(readEventInput(form({ kind: 'assessment_invite' }), 'o')).toMatchObject({ ok: true, row: { deadline_at: null, deadline_tz: null } });
    expect(readEventInput(form({ deadlineAt: '2026-12-10T17:00', deadlineTz: 'America/Chicago' }), 'o').ok).toBe(false);
  });
  it('requires issue and next action for a blocker and ignores blocker text otherwise', () => {
    expect(readEventInput(form({ kind: 'blocker_opened', issue: 'Code needed' }), 'o').ok).toBe(false);
    expect(readEventInput(form({ kind: 'blocker_opened', issue: 'Code needed', nextAction: 'Enter the code', group: 'verification' }), 'o'))
      .toMatchObject({ ok: true, row: { detail: { issue: 'Code needed', nextAction: 'Enter the code', group: 'verification' } } });
    expect(readEventInput(form({ issue: 'ignored' }), 'o')).toMatchObject({ ok: true, row: { detail: {} } });
    const long = '漢'.repeat(500);
    expect(readEventInput(form({ kind: 'blocker_opened', issue: long, tried: long, saved: long, nextAction: long }), 'o')).toMatchObject({ ok: false, error: expect.stringContaining('too long') });
  });
});
