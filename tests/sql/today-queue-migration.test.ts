import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
const read = (name: string) => readFileSync(join(process.cwd(), 'supabase/migrations', name), 'utf8');
it('adds only a nullable date column, preserving records, security and triggers (local PGlite only)', async () => {
    const migration = read('20261022000000_add_planned_application_date.sql');
    expect(migration.trim()).toMatch(/^alter table public\.applications\s+add column(?: if not exists)? planned_application_date date;$/i);
    const db = new PGlite();
    try {
        await db.exec("create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create role anon nologin; create role authenticated nologin;");
        await db.exec(read('20261015000000_create_applications.sql'));
        await db.exec(read('20261021000000_add_application_followups.sql'));
        const owner = '11111111-1111-4111-8111-111111111111';
        const other = '22222222-2222-4222-8222-222222222222';
        await db.query('insert into auth.users values ($1),($2)', [owner, other]);
        const row = (await db.query<{
            id: string;
        }>("insert into public.applications(owner_id,company,role,stage,applied_date,follow_up_date,follow_up_completed) values ($1,'Fictional Co','Engineer','saved',null,'2026-10-23',false) returning id", [owner])).rows[0];
        const security = async () => ({ policies: (await db.query('select * from pg_policies order by policyname')).rows, grants: (await db.query("select grantee,privilege_type from information_schema.role_table_grants where table_name='applications' order by grantee,privilege_type")).rows, triggers: (await db.query("select tgname from pg_trigger where tgrelid='public.applications'::regclass order by tgname")).rows, rls: (await db.query("select relrowsecurity,relforcerowsecurity from pg_class where oid='public.applications'::regclass")).rows });
        const before = await security();
        const record = (await db.query<Record<string, unknown>>('select * from public.applications')).rows[0];
        await db.exec(migration);
        expect(await security()).toEqual(before);
        expect((await db.query<Record<string, unknown>>('select * from public.applications')).rows[0]).toEqual({ ...record, planned_application_date: null });
        expect((await db.query("select is_nullable,data_type,column_default from information_schema.columns where table_name='applications' and column_name='planned_application_date'")).rows).toEqual([{ is_nullable: 'YES', data_type: 'date', column_default: null }]);
        await db.exec(`set role authenticated; set request.jwt.claim.sub='${owner}';`);
        for (const date of ['2026-10-22', '2026-11-01', null]) {
            expect((await db.query('update public.applications set planned_application_date=$1 where id=$2 and owner_id=$3 returning id', [date, row.id, owner])).rows).toEqual([{ id: row.id }]);
            expect((await db.query('select stage,applied_date,follow_up_date::text,follow_up_completed,planned_application_date::text from public.applications where id=$1', [row.id])).rows[0]).toEqual({ stage: 'saved', applied_date: null, follow_up_date: '2026-10-23', follow_up_completed: false, planned_application_date: date });
        }
        await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${other}';`);
        expect((await db.query("update public.applications set planned_application_date='2026-12-01' where id=$1 returning id", [row.id])).rows).toEqual([]);
        await db.exec('reset role; set role anon;');
        await expect(db.query('select planned_application_date from public.applications')).rejects.toMatchObject({ code: '42501' });
    }
    finally {
        await db.close();
    }
});
