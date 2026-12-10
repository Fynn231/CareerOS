-- Applied to the hosted project on 2026-12-09 via the Supabase SQL editor (owner-approved). Not recorded in supabase_migrations history; see docs/ci-notes.md.
-- Adds owner-entered skill tags to résumé versions and an optional posting description to applications,
-- so résumé selection can match real terms instead of guessing. Rollback: docs/skill-tags-description.rollback.sql
-- Requires 20261022010000_create_resume_library.sql. The résumé file itself stays immutable:
-- owners may update only skill_tags, never the file, name, label or hash.
begin;

-- CHECK constraints cannot contain subqueries, so the per-tag rules live in an immutable function.
create function public.valid_skill_tags(tags text[]) returns boolean
    language sql immutable parallel safe set search_path = ''
as $$
    select tags is not null
        and cardinality(tags) <= 40
        and not exists (
            select 1 from pg_catalog.unnest(tags) as t
            where t is null or pg_catalog.char_length(pg_catalog.btrim(t)) not between 1 and 60 or t ~ '[[:cntrl:]]'
        )
$$;
revoke all on function public.valid_skill_tags(text[]) from public;
grant execute on function public.valid_skill_tags(text[]) to authenticated;

alter table public.resume_documents
    add column skill_tags text[] not null default '{}',
    add constraint resume_documents_skill_tags_check check (public.valid_skill_tags(skill_tags));

grant update (skill_tags) on table public.resume_documents to authenticated;
create policy resume_documents_update_own on public.resume_documents
    for update to authenticated
    using (auth.uid() = owner_id)
    with check (auth.uid() = owner_id);

alter table public.applications
    add column description text,
    add constraint applications_description_check check (
        description is null or char_length(description) <= 20000
    );

commit;
