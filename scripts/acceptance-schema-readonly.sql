-- Supabase SQL-editor readback only. Does not read application rows or change schema/data.
begin read only;

-- A filename in local migrations is not proof that it was applied remotely.
with expected(table_name, column_name) as (values
 ('applications','id'), ('applications','owner_id'), ('applications','stage'),
 ('applications','applied_date'), ('applications','follow_up_date'),
 ('applications','follow_up_completed'), ('applications','planned_application_date'),
 ('applications','discovery_source'), ('applications','discovery_job_id'),
 ('contacts','application_id'), ('contacts','owner_id'),
 ('resume_references','application_id'), ('resume_references','owner_id'),
 ('resume_documents','object_path'), ('resume_documents','sha256'),
 ('application_resume_selections','application_id'),
 ('application_resume_selections','resume_document_id'),
 ('application_resume_selections','owner_id')
)
select e.table_name, e.column_name, c.column_name is not null as present,
       c.data_type, c.is_nullable
from expected e left join information_schema.columns c
 on c.table_schema='public' and c.table_name=e.table_name and c.column_name=e.column_name
order by e.table_name, e.column_name;

select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in
 ('applications','contacts','resume_references','resume_documents','application_resume_selections')
order by c.relname;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where (schemaname='public' and tablename in
 ('applications','contacts','resume_references','resume_documents','application_resume_selections'))
 or (schemaname='storage' and tablename='objects')
order by schemaname, tablename, policyname;

select t.relname as table_name, c.conname, pg_get_constraintdef(c.oid) as definition
from pg_constraint c join pg_class t on c.conrelid=t.oid
join pg_namespace n on t.relnamespace=n.oid
where n.nspname='public' and t.relname in
 ('applications','contacts','resume_references','resume_documents','application_resume_selections')
order by t.relname, c.conname;

select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema='public' and table_name in
 ('applications','contacts','resume_references','resume_documents','application_resume_selections')
 and grantee in ('anon','authenticated','PUBLIC')
order by table_name, grantee, privilege_type;

select t.tgname, pg_get_triggerdef(t.oid) as definition
from pg_trigger t join pg_class c on t.tgrelid=c.oid
join pg_namespace n on c.relnamespace=n.oid
where n.nspname='public' and c.relname='applications' and not t.tgisinternal;

select p.proname, p.proconfig, p.proacl
from pg_proc p join pg_namespace n on p.pronamespace=n.oid
where n.nspname='public' and p.proname in ('applications_set_updated_at','rls_auto_enable');

select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id='careeros-resumes';

rollback;
