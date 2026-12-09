-- COS-RESUMES-001: manual, owner-private resume-reference metadata.
-- Additive: existing applications/contacts/follow-up schema, policies, and
-- triggers are unchanged. Metadata is not document storage, upload proof,
-- hash verification, ATS attachment, or submission evidence.

create table if not exists public.resume_references (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users(id) on delete cascade,
    application_id uuid not null,
    version_key text not null,
    source_sha256 text,
    rationale text not null default '',
    created_at timestamptz not null default now(),
    constraint resume_references_version_key_check check (
        version_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$'
    ),
    constraint resume_references_source_sha256_check check (
        source_sha256 is null or source_sha256 ~ '^[0-9A-Fa-f]{64}$'
    ),
    constraint resume_references_rationale_check check (
        char_length(rationale) <= 2000
    ),
    constraint resume_references_application_owner_fkey
        foreign key (application_id, owner_id)
        references public.applications (id, owner_id)
        on delete cascade
);

alter table public.resume_references enable row level security;
alter table public.resume_references force row level security;

revoke all on table public.resume_references from anon;
revoke all on table public.resume_references from authenticated;
revoke all on table public.resume_references from public;

-- Reference history is append/delete only. UPDATE is intentionally not granted.
grant select, insert, delete on table public.resume_references to authenticated;

create policy "resume_references_select_own"
    on public.resume_references
    for select
    to authenticated
    using (auth.uid() = owner_id);

create policy "resume_references_insert_own"
    on public.resume_references
    for insert
    to authenticated
    with check (auth.uid() = owner_id);

create policy "resume_references_delete_own"
    on public.resume_references
    for delete
    to authenticated
    using (auth.uid() = owner_id);
