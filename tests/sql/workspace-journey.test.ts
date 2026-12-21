// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { actionClient } from './action-client';
import { asOwner, migratedDatabase, seedOwner } from './sandbox';
import { appOrigin, sandboxOrigin } from '@/lib/supabase/sandbox.mjs';
import { planSandboxJob } from '@/app/workspace/discover/sandbox-action';
import { markPrepared } from '@/app/workspace/prepare/prepared-action';
import { saveResumeSelection } from '@/app/workspace/resume-library/actions';
import { confirmSubmission } from '@/app/workspace/prepare/submission-action';
import { updateFollowUpAction } from '@/app/workspace/followup-actions';
import { createContactAction } from '@/app/workspace/contacts/actions';
import { recordEventAction } from '@/app/workspace/operations/actions';
import { setEventDoneAction } from '@/app/workspace/today/actions';
import { commitImportAction } from '@/app/workspace/import/actions';
import { withPolicyReasons } from '@/lib/policy-queue';
import { loadOperationsRecords } from '@/lib/operations-query';
import { countApplications, deriveStatus, rankToday } from '@/lib/application-records';
import { exportRecordsCsv } from '@/lib/records-export';
import { parseImport } from '@/lib/application-import';
import { loadPreparation } from '@/lib/resume-library-server';

const boundary = vi.hoisted(() => ({ session: vi.fn(), headers: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: boundary.session }));
vi.mock('next/headers', () => ({ headers: boundary.headers }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

function form(data: Record<string, string>) {
  const result = new FormData();
  for (const [key, value] of Object.entries(data)) result.set(key, value);
  return result;
}
function local() {
  vi.stubEnv('NEXT_PUBLIC_CAREEROS_SANDBOX', '1');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', sandboxOrigin);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_fixture');
  vi.stubEnv('APP_ORIGIN', appOrigin);
  boundary.headers.mockResolvedValue(new Headers({ origin: appOrigin, host: new URL(appOrigin).host }));
}

it('refuses a fictional save outside the sandbox, cross-origin, signed out or on failed verification', async () => {
  const input = form({ requisition: 'CK-41' });
  expect(await planSandboxJob({}, input)).toHaveProperty('error');
  local();
  boundary.headers.mockResolvedValueOnce(new Headers({ origin: 'https://example.test' }));
  expect(await planSandboxJob({}, input)).toEqual({ error: 'Invalid request origin.' });
  expect(boundary.session).not.toHaveBeenCalled();
  boundary.session.mockResolvedValueOnce({ user: null }).mockRejectedValueOnce(new Error());
  expect(await planSandboxJob({}, input)).toHaveProperty('error');
  expect(await planSandboxJob({}, input)).toHaveProperty('error');
});

it('persists a fictional role across actions, protects the selection and only counts evidence', async () => {
  local();
  const outbound = vi.fn(() => { throw new Error('Unexpected network request'); });
  vi.stubGlobal('fetch', outbound);
  const { db } = await migratedDatabase();
  try {
    const other = await seedOwner(db);
    const { owner, rows } = await seedOwner(db);
    const client = actionClient(db);
    boundary.session.mockResolvedValue({ user: { id: owner }, client, error: null });
    const add = () => planSandboxJob({}, form({ requisition: 'CK-41', owner_id: other.owner, stage: 'applied' }));
    const saved = await add();
    expect(saved.id).toBeTruthy();
    const id = saved.id!;
    expect((await add()).error).toMatch(/already saved/i);
    const request = form({ applicationId: id });
    const read = async () => {
      const result = await withPolicyReasons(client, owner, await loadOperationsRecords(client, owner));
      expect(result.complete).toBe(true);
      const apps = result.apps!;
      return { apps, events: result.events, status: deriveStatus(apps.find(a => a.id === id)!, result.events),
        counts: countApplications(apps, result.events) };
    };
    expect((await read()).status).toBe('not_started');
    expect((await markPrepared(request)).error).toMatch(/choice/);
    const select = (documentId: string) => saveResumeSelection(form({ applicationId: id, documentId }));
    expect((await select(other.rows.resume_documents[0].id)).error).toBeTruthy();
    const doc = rows.resume_documents[0].id;
    const choice = await select(doc); expect(choice, choice.error).toHaveProperty('message');
    const prep = await loadPreparation(client, owner);
    expect(prep.selections).toContainEqual({ application_id: id, resume_document_id: doc });
    request.set('fields', 'reviewed');
    request.set('legal', 'waiting');
    request.set('documentId', doc);
    expect((await markPrepared(request)).error).toMatch(/attestations/);
    request.set('legal', 'none');
    request.set('documentId', other.rows.resume_documents[0].id);
    expect((await markPrepared(request)).error).toMatch(/changed/);
    expect((await read()).status).toBe('not_started');
    request.set('documentId', doc);
    request.set('keys', 'city');
    request.set('versions', '1');
    expect((await markPrepared(request)).error).toMatch(/missing/);
    await db.query("insert into candidate_facts(owner_id,key,revision,category,value,provenance) values($1,'city',1,'field','North Bay','owner_confirmed')",[owner]);
    request.set('versions', '2');
    expect((await markPrepared(request)).error).toMatch(/changed/);
    request.set('versions', '1');
    expect(await markPrepared(request)).toHaveProperty('message');
    expect((await markPrepared(request)).message).toMatch(/already/i);
    expect((await read()).status).toBe('ready');
    await db.query("insert into candidate_facts(owner_id,key,revision,category,value,provenance) values($1,'district',1,'field','West','owner_confirmed')",[owner]);
    expect((await read()).status).toBe('ready');
    await db.query("insert into candidate_facts(owner_id,key,revision,category,value,provenance) values($1,'city',2,'field','South Bay','owner_confirmed')",[owner]);
    const correction = await read();
    expect(correction.status).toBe('review_fields');
    expect(correction.counts.ready).toBe(1); // only the seed
    const agenda = rankToday({...correction,leads:[],now:new Date()});
    expect(agenda.queue.some(c=>c.applicationId===id)).toBe(false);
    expect(agenda.blocked).toContainEqual(expect.objectContaining({applicationId:id,group:'facts'}));
    expect(exportRecordsCsv(correction.apps,correction.events)).not.toMatch(/city|South Bay|North Bay/);
    expect((await markPrepared(request)).error).toMatch(/changed/);
    request.set('versions','2');
    expect((await markPrepared(request)).message).toMatch(/Marked ready/);
    expect((await read()).status).toBe('ready');
    expect(await select('')).toHaveProperty('message');
    const stale = await read();
    expect(stale.status).toBe('review_resume');
    expect(rankToday({...stale, leads:[], now:new Date()}).queue.some(c=>c.applicationId===id)).toBe(false);
    expect(await select(doc)).toHaveProperty('message');
    expect((await read()).status).toBe('ready');

    expect(await createContactAction({}, form({ name: 'Reef Vale', applicationId: id }))).toHaveProperty('message');
    for (const [date, done] of [['2026-12-24','false'], ['2026-12-24','true'], ['2026-12-24','false'], ['','false']]) {
      expect(await updateFollowUpAction({}, form({id, followUpDate: date, followUpCompleted: done}))).toHaveProperty('message');
      const row = await db.query('select follow_up_date::text,follow_up_completed,planned_application_date is not null as planned from applications where id=$1', [id]);
      expect(row.rows).toEqual([{follow_up_date: date || null, follow_up_completed: done === 'true', planned: true}]);
    }
    const blocked = await planSandboxJob({}, form({ requisition: 'PC-27' }));
    expect(blocked.id).toBeTruthy();
    expect(await recordEventAction({}, form({ applicationId: blocked.id!, kind: 'blocker_opened',
      issue: 'Question needs review', nextAction: 'Check the fictional posting' }))).toHaveProperty('message');
    expect((await read()).counts.blocked).toBe(1);
    const confirmation = form({ applicationId: id, appliedDate: '2025-01-02' });
    expect(await confirmSubmission(confirmation)).toHaveProperty('error');
    confirmation.set('confirmed', 'yes');
    expect(await confirmSubmission(confirmation)).toHaveProperty('message');
    expect((await read()).status).toBe('pending_confirmation');
    expect((await read()).counts.confirmed).toBe(0);

    const event = (kind: string, fields = {}) => recordEventAction({}, form({applicationId: id, kind, ...fields}));
    const receipt = () => event('employer_receipt', { dedupeKey: 'fictional-41' });
    expect(await receipt()).toHaveProperty('message');
    expect((await receipt()).message).toMatch(/already/);
    expect(await event('rejection', { dedupeKey: 'fictional-41' })).toHaveProperty('error');
    expect((await read()).counts.confirmed).toBe(1);
    expect(await event('interview_invite', { deadlineAt: '2027-01-12T16:00', deadlineTz: 'America/Chicago' })).toHaveProperty('message');
    const invite = (await read()).events.find(e => e.kind === 'interview_invite')!;
    expect(invite.deadlineAt).toBe('2027-01-12T22:00:00.000Z');
    // Fixed clock: a live clock would make the 2027-01-12 invite overdue and change the ranking after that date.
    const queue = async () => rankToday({ ...await read(), now: new Date('2026-12-20T12:00:00Z'), leads: [] });
    expect((await queue()).next?.eventId).toBe(invite.id);
    expect((await queue()).blocked[0].applicationId).toBe(blocked.id);
    for (const done of ['yes', 'no']) {
      expect(await setEventDoneAction({}, form({eventId: invite.id!, done}))).toHaveProperty('message');
      const ranked = await queue();
      expect((done === 'yes' ? ranked.done : ranked.queue).some(item => item.eventId === invite.id)).toBe(true);
      expect(Boolean((await read()).events.find(e => e.id === invite.id)?.completedAt)).toBe(done === 'yes');
    }
    await db.query("update applications set stage='interview' where id=$1", [id]);
    expect(await confirmSubmission(confirmation)).toHaveProperty('error');
    expect((await read()).apps.find(a => a.id === id)?.stage).toBe('interview');

    const csv = 'employer,title,requisition_id,status\nGlass Orchard,Analyst,GO-1,saved';
    expect(parseImport(csv, 'csv').errors).toEqual([]);
    expect((await read()).apps).toHaveLength(4);
    const uncertain = csv + '\nLantern Vale Labs,Systems analyst,,saved';
    expect(await commitImportAction(uncertain, 'csv')).toHaveProperty('error');
    expect((await read()).apps).toHaveLength(4);
    expect(await commitImportAction(csv, 'csv')).toHaveProperty('message');
    expect((await commitImportAction(csv, 'csv')).message).toMatch(/already saved/);
    const before = await read();
    const backup = exportRecordsCsv(before.apps, before.events);
    expect(parseImport(backup, 'csv').errors).toEqual([]);
    expect((await commitImportAction(backup, 'csv')).message).toMatch(/already saved|no new/i);
    expect(await read()).toEqual(before);
    await asOwner(db, other.owner);
    expect((await db.query('select * from applications where id=$1',[id])).rows).toHaveLength(0);
    await asOwner(db, owner);
    expect(await read()).toEqual(before);
    expect((await db.query('select name from contacts where application_id=$1',[id])).rows).toEqual([{ name: 'Reef Vale' }]);
    expect(outbound).not.toHaveBeenCalled();
  } finally { await db.close(); }
});
