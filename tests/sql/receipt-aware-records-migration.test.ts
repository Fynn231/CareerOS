import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const OWNER_A = '11111111-1111-1111-1111-111111111111';
const OWNER_B = '22222222-2222-2222-2222-222222222222';

type DbError = { code?: string; constraint?: string };
const reject = async (run: () => Promise<unknown>): Promise<DbError> => {
  try { await run(); } catch (e) { return e as DbError; }
  throw new Error('expected the database to reject this statement');
};

describe('receipt-aware records migration (in-memory PGlite, not hosted verification)', () => {
  let db: PGlite;
  const asOwner = async (owner: string | null) => {
    await db.exec('RESET ROLE; RESET request.jwt.claim.sub;');
    if (owner) { await db.exec('SET ROLE authenticated;'); await db.exec(`SET request.jwt.claim.sub = '${owner}';`); }
  };
  const app = async (owner: string, company: string, role: string, req: string | null = null) =>
    String((await db.query<{ id: string }>(
      `INSERT INTO public.applications (owner_id, company, role, stage, requisition_id) VALUES ($1,$2,$3,'saved',$4) RETURNING id`,
      [owner, company, role, req])).rows[0].id);
  const event = (owner: string, appId: string, kind: string, extra: Record<string, unknown> = {}) =>
    db.query(
      `INSERT INTO public.application_events (owner_id, application_id, kind, dedupe_key, deadline_at, deadline_tz, detail)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
      [owner, appId, kind, extra.dedupe ?? null, extra.deadlineAt ?? null, extra.deadlineTz ?? null, JSON.stringify(extra.detail ?? {})]);

  beforeAll(async () => {
    db = new PGlite();
    await db.exec('CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid primary key);');
    await db.exec(`CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
    await db.exec('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;');
    await db.exec(read('supabase/migrations/20261015000000_create_applications.sql'));
    await db.exec(read('supabase/migrations/20261021010000_create_contacts.sql'));
    await db.exec(`INSERT INTO public.applications (owner_id, company, role, stage) SELECT '${OWNER_A}', 'Legacy Co', 'Old', 'applied' WHERE false;`);
    await db.query('INSERT INTO auth.users (id) VALUES ($1), ($2)', [OWNER_A, OWNER_B]);
    await db.query(`INSERT INTO public.applications (owner_id, company, role, stage) VALUES ($1,'Legacy Co','Old Role','applied')`, [OWNER_A]);
    await db.exec(read('supabase/migrations/20261209000000_add_receipt_aware_records.sql'));
  });
  beforeEach(async () => { await db.exec('RESET ROLE; RESET request.jwt.claim.sub;'); });
  afterAll(async () => { await db?.close(); });

  it('keeps existing rows valid with the main track and no requisition', async () => {
    const r = await db.query<Record<string, unknown>>(`SELECT track, requisition_id, canonical_url FROM public.applications WHERE company='Legacy Co'`);
    expect(r.rows[0]).toEqual({ track: 'main', requisition_id: null, canonical_url: null });
  });

  it('rejects invalid track, blank requisition and non-http URLs', async () => {
    await reject(() => db.query(`INSERT INTO public.applications (owner_id, company, role, stage, track) VALUES ($1,'X','Y','saved','other')`, [OWNER_A]));
    await reject(() => db.query(`INSERT INTO public.applications (owner_id, company, role, stage, requisition_id) VALUES ($1,'X','Y','saved','   ')`, [OWNER_A]));
    await reject(() => db.query(`INSERT INTO public.applications (owner_id, company, role, stage, canonical_url) VALUES ($1,'X','Y','saved','javascript:alert(1)')`, [OWNER_A]));
  });

  it('blocks exact duplicate employer + requisition per owner but allows different requisitions and other owners', async () => {
    await app(OWNER_A, 'Harbor County IT', 'Help Desk Analyst', 'REQ-1042');
    const err = await reject(() => app(OWNER_A, ' harbor county it ', 'Help Desk Analyst', ' req-1042 '));
    expect(err.code).toBe('23505');
    await app(OWNER_A, 'Harbor County IT', 'Help Desk Analyst', 'REQ-1043');
    await app(OWNER_B, 'Harbor County IT', 'Help Desk Analyst', 'REQ-1042');
  });

  it('enforces forced RLS with owner-only policies and no delete or anon access', async () => {
    const t = await db.query<Record<string, unknown>>(`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid='public.application_events'::regclass`);
    expect(t.rows[0]).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const pol = await db.query<{ policyname: string }>(`SELECT policyname FROM pg_policies WHERE tablename='application_events' ORDER BY 1`);
    expect(pol.rows.map(r => r.policyname)).toEqual(['application_events_insert_own', 'application_events_select_own', 'application_events_update_own']);
    await db.exec('SET ROLE anon;');
    await reject(() => db.query('SELECT * FROM public.application_events'));
  });

  it('isolates owners and rejects an event for another owner\'s application', async () => {
    const a = await app(OWNER_A, 'Iso Co', 'R1');
    await asOwner(OWNER_A);
    await event(OWNER_A, a, 'prepared');
    await asOwner(OWNER_B);
    expect((await db.query('SELECT * FROM public.application_events')).rows).toHaveLength(0);
    await reject(() => event(OWNER_B, a, 'prepared'));        // FK (application_id, owner_id)
    await reject(() => event(OWNER_A, a, 'prepared'));        // RLS with check
  });

  it('is append-only: owners can mark completed but not edit other columns or delete', async () => {
    const a = await app(OWNER_A, 'Append Co', 'R1');
    await asOwner(OWNER_A);
    await event(OWNER_A, a, 'recruiter_reply');
    await db.query(`UPDATE public.application_events SET completed_at = now() WHERE application_id = $1`, [a]);
    await reject(() => db.query(`UPDATE public.application_events SET kind = 'offer' WHERE application_id = $1`, [a]));
    await reject(() => db.query(`DELETE FROM public.application_events WHERE application_id = $1`, [a]));
  });

  it('dedupes receipts per owner by dedupe_key, so a repeated receipt cannot be stored twice', async () => {
    const a = await app(OWNER_A, 'Dedupe Co', 'R1');
    await asOwner(OWNER_A);
    await event(OWNER_A, a, 'employer_receipt', { dedupe: 'mail-1' });
    const err = await reject(() => event(OWNER_A, a, 'employer_receipt', { dedupe: 'mail-1' }));
    expect(err.code).toBe('23505');
    await event(OWNER_A, a, 'employer_receipt'); // null keys are allowed
  });

  it('requires a timezone for deadlines and limits them to assessment and interview invites', async () => {
    const a = await app(OWNER_A, 'Deadline Co', 'R1');
    await asOwner(OWNER_A);
    await event(OWNER_A, a, 'assessment_invite', { deadlineAt: '2026-12-10T23:00:00Z', deadlineTz: 'America/Chicago' });
    await event(OWNER_A, a, 'interview_invite'); // no deadline stated is valid
    await reject(() => event(OWNER_A, a, 'assessment_invite', { deadlineAt: '2026-12-10T23:00:00Z' }));
    await reject(() => event(OWNER_A, a, 'recruiter_reply', { deadlineAt: '2026-12-10T23:00:00Z', deadlineTz: 'America/Chicago' }));
  });

  it('rejects unknown kinds, non-object detail and oversized detail', async () => {
    const a = await app(OWNER_A, 'Shape Co', 'R1');
    await asOwner(OWNER_A);
    await reject(() => event(OWNER_A, a, 'bogus'));
    await reject(() => event(OWNER_A, a, 'prepared', { detail: ['x'] }));
    await reject(() => event(OWNER_A, a, 'prepared', { detail: { x: 'y'.repeat(4100) } }));
  });

  it('cascades events away only when the application is deleted, and rollback restores the original shape', async () => {
    const a = await app(OWNER_A, 'Cascade Co', 'R1');
    await asOwner(OWNER_A);
    await event(OWNER_A, a, 'prepared');
    await asOwner(null);
    await db.query('DELETE FROM public.applications WHERE id = $1', [a]);
    expect((await db.query('SELECT 1 FROM public.application_events WHERE application_id = $1', [a])).rows).toHaveLength(0);
    await db.exec(read('docs/receipt-aware-records.rollback.sql'));
    const cols = await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name='applications' AND column_name IN ('requisition_id','canonical_url','track')`);
    expect(cols.rows).toHaveLength(0);
    expect((await db.query(`SELECT to_regclass('public.application_events') AS t`)).rows[0]).toEqual({ t: null });
  });
});
