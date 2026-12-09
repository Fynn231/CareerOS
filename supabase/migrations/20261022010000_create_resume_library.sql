-- Local additive migration only. Apply only after exact hosted SQL approval.
-- A preexisting bucket deliberately fails this transaction; do not silently alter it.
begin;
create table public.resume_documents (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 friendly_name text not null check (char_length(btrim(friendly_name)) > 0 and char_length(friendly_name) <= 120 and friendly_name !~ '[[:cntrl:]]'),
 version_label text not null check (char_length(btrim(version_label)) > 0 and char_length(version_label) <= 120 and version_label !~ '[[:cntrl:]]'),
 original_filename text not null check (char_length(original_filename) between 1 and 200 and original_filename !~ '[[:cntrl:]/\\]'),
 mime_type text not null check (mime_type in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
 size_bytes integer not null check (size_bytes between 1 and 5242880),
 sha256 text not null check (char_length(sha256)=64 and sha256 ~ '^[0-9a-f]{64}$'),
 object_path text not null unique,
 created_at timestamptz not null default now(),
 unique(id,owner_id),
 constraint resume_documents_object_path_check check (
  object_path = owner_id::text || '/' || id::text || case when mime_type='application/pdf' then '.pdf' else '.docx' end
 ),
 constraint resume_documents_extension_check check (
  lower(original_filename) like case when mime_type='application/pdf' then '%.pdf' else '%.docx' end
 )
);
create table public.application_resume_selections (
 application_id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 resume_document_id uuid not null,
 constraint application_resume_selections_application_owner_fkey foreign key(application_id,owner_id) references public.applications(id,owner_id) on delete cascade,
 constraint application_resume_selections_document_owner_fkey foreign key(resume_document_id,owner_id) references public.resume_documents(id,owner_id) on delete cascade
);
create index application_resume_selections_document_idx on public.application_resume_selections(resume_document_id,owner_id);
alter table public.resume_documents enable row level security;
alter table public.resume_documents force row level security;
alter table public.application_resume_selections enable row level security;
alter table public.application_resume_selections force row level security;
revoke all on public.resume_documents,public.application_resume_selections from public,anon,authenticated;
grant select,insert,delete on public.resume_documents to authenticated;
grant select,insert,update,delete on public.application_resume_selections to authenticated;
create policy resume_documents_select_own on public.resume_documents for select to authenticated using(auth.uid()=owner_id);
create policy resume_documents_insert_own on public.resume_documents for insert to authenticated with check(auth.uid()=owner_id);
create policy resume_documents_delete_own on public.resume_documents for delete to authenticated using(auth.uid()=owner_id);
create policy application_resume_selections_select_own on public.application_resume_selections for select to authenticated using(auth.uid()=owner_id);
create policy application_resume_selections_insert_own on public.application_resume_selections for insert to authenticated with check(auth.uid()=owner_id);
create policy application_resume_selections_update_own on public.application_resume_selections for update to authenticated using(auth.uid()=owner_id) with check(auth.uid()=owner_id);
create policy application_resume_selections_delete_own on public.application_resume_selections for delete to authenticated using(auth.uid()=owner_id);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('careeros-resumes','careeros-resumes',false,5242880,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
-- No global storage grants, UPDATE policy, bucket overwrite or service-role helper.
create policy careeros_resumes_select_own on storage.objects for select to authenticated using(bucket_id='careeros-resumes' and (storage.foldername(name))[1]=auth.uid()::text);
create policy careeros_resumes_insert_own on storage.objects for insert to authenticated with check(bucket_id='careeros-resumes' and (storage.foldername(name))[1]=auth.uid()::text);
create policy careeros_resumes_delete_own on storage.objects for delete to authenticated using(bucket_id='careeros-resumes' and (storage.foldername(name))[1]=auth.uid()::text);
commit;
