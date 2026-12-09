// @vitest-environment node
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, existsSync } from 'node:fs';
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222';
const da='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', dbid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
let db: PGlite;
async function actor(id:string) { await db.exec(`RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub='${id}';`); }
const migration='supabase/migrations/20261022010000_create_resume_library.sql';
beforeAll(async()=>{
 db=new PGlite();
 await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key); CREATE ROLE anon; CREATE ROLE authenticated; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$; CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); CREATE TABLE storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique(bucket_id,name)); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT USAGE ON SCHEMA storage,auth TO authenticated,anon; GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated; CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;`);
 await db.exec(readFileSync('supabase/migrations/20261015000000_create_applications.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261021010000_create_contacts.sql','utf8'));
 if(existsSync(migration)) await db.exec(readFileSync(migration,'utf8'));
 await db.exec(`INSERT INTO auth.users VALUES ('${a}'),('${b}');`);
});
afterAll(async()=>{await db?.close();});
it('creates a private immutable library and owner-bound preparation selections (local SQL, not hosted Storage)',async()=>{
 expect((await db.query<{table:string}>(`SELECT to_regclass('public.resume_documents') AS table`)).rows[0].table).toBe('resume_documents');
 for(const [owner,id] of [[a,da],[b,dbid]]) {
   await actor(owner);
   await db.query(`INSERT INTO resume_documents(id,owner_id,friendly_name,version_label,original_filename,mime_type,size_bytes,sha256,object_path) VALUES ($1,$2,'Synthetic','v1','synthetic.pdf','application/pdf',20,$3,$4)`,[id,owner,'a'.repeat(64),`${owner}/${id}.pdf`]);
   expect((await db.query('SELECT id FROM resume_documents')).rows).toEqual([{id}]);
   await db.query(`INSERT INTO storage.objects(bucket_id,name) VALUES ('careeros-resumes',$1)`,[`${owner}/${id}.pdf`]);
   expect((await db.query(`SELECT name FROM storage.objects`)).rows).toEqual([{name:`${owner}/${id}.pdf`}]);
 }
 await actor(b);
 expect((await db.query('DELETE FROM resume_documents WHERE id=$1 RETURNING id',[da])).rows).toHaveLength(0);
 await expect(db.query('UPDATE resume_documents SET friendly_name=\'overwritten\' WHERE id=$1',[dbid])).rejects.toMatchObject({code:'42501'});
 await expect(db.query(`INSERT INTO storage.objects(bucket_id,name) VALUES ('careeros-resumes',$1)`,[`${a}/forged.pdf`])).rejects.toMatchObject({code:'42501'});
 expect((await db.query(`DELETE FROM storage.objects WHERE name=$1 RETURNING name`,[`${a}/${da}.pdf`])).rows).toHaveLength(0);
 expect((await db.query(`UPDATE storage.objects SET name='overwrite' RETURNING name`)).rows).toHaveLength(0);
 const app=(await db.query<{id:string}>(`INSERT INTO applications(owner_id,company,role,stage) VALUES ($1,'Synthetic B','Engineer','saved') RETURNING id`,[b])).rows[0].id;
 await expect(db.query(`INSERT INTO application_resume_selections(owner_id,application_id,resume_document_id) VALUES ($1,$2,$3)`,[b,app,da])).rejects.toMatchObject({code:'23503'});
 await db.query(`INSERT INTO application_resume_selections(owner_id,application_id,resume_document_id) VALUES ($1,$2,$3)`,[b,app,dbid]);
 await actor(a);
 expect((await db.query('SELECT * FROM application_resume_selections')).rows).toHaveLength(0);
 await actor(b);
 await expect(db.query('UPDATE application_resume_selections SET owner_id=$1',[a])).rejects.toBeDefined();
 await db.query('DELETE FROM resume_documents WHERE id=$1',[dbid]);
 expect((await db.query('SELECT * FROM application_resume_selections')).rows).toHaveLength(0);
 expect((await db.query('SELECT stage,applied_date FROM applications WHERE id=$1',[app])).rows).toEqual([{stage:'saved',applied_date:null}]);
 await db.exec('RESET ROLE; SET ROLE anon;');
 await expect(db.query('SELECT * FROM resume_documents')).rejects.toMatchObject({code:'42501'});
 await db.exec('RESET ROLE;');
 expect((await db.query(`SELECT public,file_size_limit FROM storage.buckets WHERE id='careeros-resumes'`)).rows).toEqual([{public:false,file_size_limit:5242880}]);
});
it('bounds original label length, filename paths, MIME, sizes, hashes and immutable object keys in SQL',async()=>{
 await actor(b);
 const id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 const insert=(overrides:Record<string,unknown>={})=>{
  const row={id,owner_id:b,friendly_name:'Synthetic',version_label:'v2',original_filename:'fixture.pdf',mime_type:'application/pdf',size_bytes:20,sha256:'a'.repeat(64),object_path:`${b}/${id}.pdf`,...overrides};
  return db.query(`INSERT INTO resume_documents (${Object.keys(row).join(',')}) VALUES (${Object.keys(row).map((_,i)=>'$'+(i+1)).join(',')})`,Object.values(row));
 };
 for(const invalid of [{friendly_name:' '.repeat(121)+'x'},{version_label:'x\n'},{original_filename:'../fixture.pdf'},{mime_type:'text/html'},{size_bytes:5242881},{sha256:'a'.repeat(64)+'\n'},{object_path:`${a}/${id}.pdf`}]) await expect(insert(invalid)).rejects.toMatchObject({code:'23514'});
 await expect(insert({owner_id:a,object_path:`${a}/${id}.pdf`})).rejects.toMatchObject({code:'42501'});
});
it('lets both actors replace and clear their own selection while denying cross-owner writes and links',async()=>{
 const fixtures=[];
 for(const owner of [a,b]){
  await actor(owner);
  const app=(await db.query<{id:string}>(`INSERT INTO applications(owner_id,company,role,stage) VALUES ($1,'Synthetic selection','Engineer','saved') RETURNING id`,[owner])).rows[0].id;
  await db.exec('RESET ROLE;');
  const id=(await db.query<{id:string}>('SELECT gen_random_uuid() AS id')).rows[0].id;
  await actor(owner);
  await db.query(`INSERT INTO resume_documents(id,owner_id,friendly_name,version_label,original_filename,mime_type,size_bytes,sha256,object_path) VALUES ($1,$2,'Synthetic','v3','synthetic.pdf','application/pdf',20,$3,$4)`,[id,owner,'b'.repeat(64),`${owner}/${id}.pdf`]);
  await db.query('INSERT INTO application_resume_selections(owner_id,application_id,resume_document_id) VALUES ($1,$2,$3)',[owner,app,id]);
  expect((await db.query('SELECT application_id FROM application_resume_selections')).rows).toEqual([{application_id:app}]);
  fixtures.push({owner,app,id});
 }
 const [first,second]=fixtures;
 await actor(b);
 expect((await db.query('UPDATE application_resume_selections SET resume_document_id=$1 WHERE application_id=$2 RETURNING application_id',[second.id,first.app])).rows).toHaveLength(0);
 expect((await db.query('DELETE FROM application_resume_selections WHERE application_id=$1 RETURNING application_id',[first.app])).rows).toHaveLength(0);
 await expect(db.query('UPDATE application_resume_selections SET resume_document_id=$1 WHERE application_id=$2',[first.id,second.app])).rejects.toMatchObject({code:'23503'});
 await actor(a);
 const foreignApp=(await db.query<{id:string}>(`INSERT INTO applications(owner_id,company,role,stage) VALUES ($1,'Synthetic unselected','Engineer','saved') RETURNING id`,[a])).rows[0].id;
 await actor(b);
 await expect(db.query('INSERT INTO application_resume_selections(owner_id,application_id,resume_document_id) VALUES ($1,$2,$3)',[b,foreignApp,second.id])).rejects.toMatchObject({code:'23503'});
 for(const fixture of fixtures){
  await actor(fixture.owner);
  expect((await db.query('UPDATE application_resume_selections SET resume_document_id=$1 WHERE application_id=$2 RETURNING application_id',[fixture.id,fixture.app])).rows).toHaveLength(1);
  expect((await db.query('DELETE FROM application_resume_selections WHERE application_id=$1 RETURNING application_id',[fixture.app])).rows).toHaveLength(1);
  expect((await db.query('SELECT stage,applied_date FROM applications WHERE id=$1',[fixture.app])).rows).toEqual([{stage:'saved',applied_date:null}]);
 }
});
it('negative control detects a disposable relaxed SELECT policy',async()=>{
 await db.exec('RESET ROLE;');
 await db.exec('BEGIN; DROP POLICY resume_documents_select_own ON resume_documents; CREATE POLICY relaxed ON resume_documents FOR SELECT TO authenticated USING (true);');
 const assertOwnerIsolation=async()=>expect((await db.query('SELECT id FROM resume_documents WHERE id=$1',[da])).rows).toHaveLength(0);
 try {await actor(b); await expect(assertOwnerIsolation()).rejects.toThrow();} finally {await db.exec('RESET ROLE; ROLLBACK;');}
 await actor(b); expect((await db.query('SELECT id FROM resume_documents WHERE id=$1',[da])).rows).toHaveLength(0);
});
