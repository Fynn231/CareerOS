// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
const read=(name:string)=>readFileSync(join(process.cwd(),'supabase/migrations',name),'utf8');
it('preserves legacy rows and security while enforcing paired source identity and per-owner uniqueness (LOCAL SQL)', async()=>{
 const db=new PGlite();
 try {
  await db.exec("create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create role anon nologin; create role authenticated nologin;");
  await db.exec(read('20261015000000_create_applications.sql'));
  await db.exec(read('20261021000000_add_application_followups.sql'));
  await db.exec(read('20261022000000_add_planned_application_date.sql'));
  const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
  await db.query('insert into auth.users values ($1),($2)',[owner,other]);
  await db.query("insert into public.applications(owner_id,company,role,stage,applied_date) values ($1,'Legacy','Analyst','applied','2026-10-01')",[owner]);
  const original=(await db.query<Record<string, unknown>>('select * from public.applications')).rows[0];
  const security=async()=>({policies:(await db.query('select * from pg_policies order by policyname')).rows,grants:(await db.query("select grantee,privilege_type from information_schema.role_table_grants where table_name='applications' order by grantee,privilege_type")).rows,triggers:(await db.query("select tgname from pg_trigger where tgrelid='public.applications'::regclass order by tgname")).rows,rls:(await db.query("select relrowsecurity,relforcerowsecurity from pg_class where oid='public.applications'::regclass")).rows});
  const before=await security();
  await db.exec(read('20261022020000_add_application_discovery_identity.sql'));
  expect(await security()).toEqual(before);
  expect((await db.query<Record<string, unknown>>('select * from public.applications')).rows[0]).toEqual({...original,discovery_source:null,discovery_job_id:null});
  const insert=(actor:string,source:string|null='greenhouse:figma',id:string|null='123')=>db.query<{id:string}>("insert into public.applications(owner_id,company,role,stage,discovery_source,discovery_job_id) values ($1,'Figma','Engineer','saved',$2,$3) returning id",[actor,source,id]);
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${owner}';`);
  const first=(await insert(owner)).rows[0];
  expect((await db.query('select id from public.applications where id=$1',[first.id])).rows).toEqual([first]);
  await expect(insert(owner)).rejects.toMatchObject({code:'23505',constraint:'applications_owner_discovery_identity_key'});
  for(const [source,id] of [[null,'123'],['greenhouse:figma',null],['other','123'],['greenhouse:figma','123\n'],['greenhouse:figma','01'],['greenhouse:figma','9007199254740992'],['lever:spotify','123'],['greenhouse:figma ','123']]) await expect(insert(owner,source,id)).rejects.toMatchObject({code:'23514',constraint:'applications_discovery_identity_check'});
  await insert(owner,null,null);await insert(owner,null,null);
  await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${other}';`);
  const second=(await insert(other)).rows[0];
  expect((await db.query('select id from public.applications')).rows).toEqual([second]);
  await insert(other,'lever:spotify','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  for (const value of ['aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee\n','AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE']) await expect(insert(other,'lever:spotify',value)).rejects.toMatchObject({code:'23514'});
  expect((await db.query("update public.applications set role='Forged' where id=$1 returning id",[first.id])).rows).toEqual([]);
  expect((await db.query('delete from public.applications where id=$1 returning id',[first.id])).rows).toEqual([]);
  await expect(insert(owner,'greenhouse:figma','456')).rejects.toMatchObject({code:'42501'});
  await expect(db.query('update public.applications set owner_id=$1 where id=$2',[owner,second.id])).rejects.toMatchObject({code:'42501'});
  await db.exec('reset role; set role anon;');
  await expect(db.query<Record<string, unknown>>('select * from public.applications')).rejects.toMatchObject({code:'42501'});
  await db.exec('reset role;');
  expect((await db.query('select * from public.applications where id=$1',[original.id])).rows[0]).toEqual({...original,discovery_source:null,discovery_job_id:null});
  expect((await db.query('select role,owner_id from public.applications where id=$1',[first.id])).rows[0]).toEqual({role:'Engineer',owner_id:owner});
  // Negative control in this disposable database only: the isolation assertion
  // must detect a deliberately weakened SELECT policy. Never hosted SQL.
  await db.exec("alter policy applications_select_own on public.applications using (true);");
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${other}';`);
  const leaked=(await db.query('select id from public.applications where id=$1',[first.id])).rows;
  expect(()=>expect(leaked).toEqual([])).toThrow();
 } finally {await db.close();}
});
