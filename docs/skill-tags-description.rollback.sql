-- ROLLBACK for 20261209010000_add_skill_tags_and_job_description.sql. HELD: do not run without approval.
-- WARNING: permanently deletes all skill tags and saved posting descriptions. Export first.
begin;
drop policy if exists resume_documents_update_own on public.resume_documents;
revoke update (skill_tags) on table public.resume_documents from authenticated;
alter table public.resume_documents
    drop constraint if exists resume_documents_skill_tags_check,
    drop column if exists skill_tags;
drop function if exists public.valid_skill_tags(text[]);
alter table public.applications
    drop constraint if exists applications_description_check,
    drop column if exists description;
commit;
