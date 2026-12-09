// @vitest-environment node
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
const da = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', dbid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
let db: PGlite;
const actor = async (id: string) => { await db.exec(`RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub='${id}';`); };
const read = (p: string) => readFileSync(p, 'utf8');
const doc = (id: string, owner: string) => db.query(
  `INSERT INTO resume_documents(id,owner_id,friendly_name,version_label,original_filename,mime_type,size_bytes,sha256,object_path) VALUES ($1,$2,'Synthetic','v1','s.pdf','application/pdf',20,$3,$4)`,
  [id, owner, 'a'.repeat(64), `${owner}/${id}.pdf`]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key); CREATE ROLE anon; CREATE ROLE authenticated; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); CREATE TABLE storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique(bucket_id,name)); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT USAGE ON SCHEMA storage,auth TO authenticated,anon; GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated; CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;`);
  for (const m of ['20261015000000_create_applications', '20261021010000_create_contacts', '20261022010000_create_resume_library'])
    await db.exec(read(`supabase/migrations/${m}.sql`));
  await db.exec(`INSERT INTO auth.users VALUES ('${a}'),('${b}');`);
  await actor(a); await doc(da, a); await actor(b); await doc(dbid, b);
  await db.exec('RESET ROLE;');
  await db.exec(read('supabase/migrations/20261209010000_add_skill_tags_and_job_description.sql'));
});
afterAll(async () => { await db?.close(); });

it('defaults existing résumés to no tags and lets an owner set only their own tags (local SQL)', async () => {
  await actor(a);
  expect((await db.query<{ skill_tags: string[] }>('SELECT skill_tags FROM resume_documents')).rows).toEqual([{ skill_tags: [] }]);
  await db.query(`UPDATE resume_documents SET skill_tags = ARRAY['sql','excel'] WHERE id=$1`, [da]);
  expect((await db.query('UPDATE resume_documents SET skill_tags = ARRAY[\'x\'] WHERE id=$1 RETURNING id', [dbid])).rows).toHaveLength(0);
  await actor(b);
  expect((await db.query<{ skill_tags: string[] }>('SELECT skill_tags FROM resume_documents')).rows).toEqual([{ skill_tags: [] }]);
});

it('keeps the résumé file itself immutable: no other column can be updated', async () => {
  await actor(a);
  for (const col of ["friendly_name='x'", "version_label='x'", "sha256='" + 'b'.repeat(64) + "'", "object_path='x/y.pdf'"])
    await expect(db.query(`UPDATE resume_documents SET ${col} WHERE id=$1`, [da])).rejects.toMatchObject({ code: '42501' });
});

it('rejects invalid tags: too many, blank, too long, null elements', async () => {
  await actor(a);
  const bad = [
    `ARRAY(SELECT 't'||g FROM generate_series(1,41) g)`, `ARRAY['  ']`, `ARRAY['${'x'.repeat(61)}']`, `ARRAY['ok', NULL]`, `ARRAY[E'tab\\there']`,
  ];
  for (const expr of bad)
    await expect(db.query(`UPDATE resume_documents SET skill_tags = ${expr} WHERE id=$1`, [da])).rejects.toMatchObject({ code: '23514' });
});

it('stores a posting description up to 20000 characters and rejects longer ones', async () => {
  await actor(a);
  const id = (await db.query<{ id: string }>(`INSERT INTO applications(owner_id,company,role,stage,description) VALUES ($1,'Co','Role','saved',$2) RETURNING id`, [a, 'd'.repeat(20000)])).rows[0].id;
  await db.query('UPDATE applications SET description = NULL WHERE id=$1', [id]);
  await expect(db.query(`UPDATE applications SET description=$2 WHERE id=$1`, [id, 'd'.repeat(20001)])).rejects.toMatchObject({ code: '23514' });
});

it('rolls back cleanly, leaving the original immutable library shape', async () => {
  await db.exec('RESET ROLE;');
  await db.exec(read('docs/skill-tags-description.rollback.sql'));
  const cols = await db.query(`SELECT column_name FROM information_schema.columns WHERE (table_name='resume_documents' AND column_name='skill_tags') OR (table_name='applications' AND column_name='description')`);
  expect(cols.rows).toHaveLength(0);
  await actor(a);
  await expect(db.query(`UPDATE resume_documents SET friendly_name='x' WHERE id=$1`, [da])).rejects.toMatchObject({ code: '42501' });
});
