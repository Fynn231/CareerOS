-- Applied to the hosted project on 2026-12-09 via the Supabase SQL editor (owner-approved). Not recorded in supabase_migrations history; see docs/ci-notes.md.
-- Ticket T2 for receipt-aware application records (see docs/receipt-aware-records.rollback.sql).
--
-- Adds: requisition ID, canonical URL and track to applications, and an append-only
-- application_events table (receipts, invites, blockers). A submission counts only when an
-- employer_receipt or portal_confirmation event exists; that is derived in code, not stored.
-- Existing rows, stages, policies, grants and the application XP tables are untouched.
-- Requires applications_id_owner_id_key from 20261021010000_create_contacts.sql.
begin;

alter table public.applications
    add column requisition_id text,
    add column canonical_url text,
    add column track text not null default 'main',
    add constraint applications_requisition_id_check check (
        requisition_id is null or char_length(btrim(requisition_id)) between 1 and 120
    ),
    add constraint applications_canonical_url_check check (
        canonical_url is null or (
            char_length(canonical_url) <= 2048
            and canonical_url ~ '^https?://[^[:space:]/?#]+'
        )
    ),
    add constraint applications_track_check check (track in ('main', 'side_income'));

-- Safety net for exact duplicates only. Looser matches (legal suffixes, review cases) stay in code.
create unique index applications_owner_employer_requisition_key
    on public.applications (owner_id, lower(btrim(company)), upper(btrim(requisition_id)))
    where requisition_id is not null;

create table public.application_events (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users(id) on delete cascade,
    application_id uuid not null,
    kind text not null,
    occurred_at timestamptz not null default now(),
    source text not null default 'manual',
    dedupe_key text,
    deadline_at timestamptz,
    deadline_tz text,
    completed_at timestamptz,
    -- Snapshot of the exact résumé used. Deliberately no foreign key: the record must survive
    -- deletion of the document.
    resume_document_id uuid,
    resume_version_label text,
    detail jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    constraint application_events_application_owner_fkey
        foreign key (application_id, owner_id)
        references public.applications (id, owner_id)
        on delete cascade,
    constraint application_events_kind_check check (kind in (
        'prepared', 'authorized', 'employer_receipt', 'portal_confirmation', 'assessment_invite',
        'interview_invite', 'recruiter_reply', 'rejection', 'offer', 'blocker_opened', 'blocker_resolved'
    )),
    constraint application_events_source_check check (source in ('manual', 'import')),
    constraint application_events_dedupe_key_check check (
        dedupe_key is null or char_length(btrim(dedupe_key)) between 1 and 200
    ),
    constraint application_events_deadline_check check (
        deadline_at is null or (
            deadline_tz is not null
            and char_length(btrim(deadline_tz)) between 1 and 64
            and kind in ('assessment_invite', 'interview_invite')
        )
    ),
    constraint application_events_resume_label_check check (
        resume_version_label is null or char_length(resume_version_label) <= 120
    ),
    constraint application_events_detail_check check (
        jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 4000
    )
);

create unique index application_events_owner_dedupe_key
    on public.application_events (owner_id, dedupe_key)
    where dedupe_key is not null;
create index application_events_application_idx
    on public.application_events (application_id, occurred_at);

alter table public.application_events enable row level security;
alter table public.application_events force row level security;

revoke all on table public.application_events from public;
revoke all on table public.application_events from anon;
revoke all on table public.application_events from authenticated;

-- Append-only: owners can read and add events, and only mark an event completed.
-- No delete grant. Events disappear only when their application is deleted (cascade).
grant select, insert on table public.application_events to authenticated;
grant update (completed_at) on table public.application_events to authenticated;

create policy "application_events_select_own"
    on public.application_events for select to authenticated
    using (auth.uid() = owner_id);

create policy "application_events_insert_own"
    on public.application_events for insert to authenticated
    with check (auth.uid() = owner_id);

create policy "application_events_update_own"
    on public.application_events for update to authenticated
    using (auth.uid() = owner_id)
    with check (auth.uid() = owner_id);

commit;
