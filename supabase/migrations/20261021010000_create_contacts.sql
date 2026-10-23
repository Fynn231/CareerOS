-- COS-RECRUITERS-001: owner-private recruiter contacts.
-- Additive: existing applications RLS, policies, grants, and triggers are unchanged.
-- The composite foreign key requires applications(id, owner_id) to be unique first.

alter table public.applications
  add constraint applications_id_owner_id_key unique (id, owner_id);

create table if not exists public.contacts (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users(id) on delete cascade,
    name text not null,
    company text,
    email text,
    notes text not null default '',
    application_id uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint contacts_name_check check (char_length(btrim(name)) between 1 and 200),
    constraint contacts_company_check check (company is null or char_length(company) <= 200),
    constraint contacts_email_check check (email is null or char_length(email) <= 320),
    constraint contacts_notes_check check (char_length(notes) <= 5000),
    constraint contacts_application_owner_fkey
        foreign key (application_id, owner_id)
        references public.applications (id, owner_id)
        on delete set null (application_id)
);

alter table public.contacts enable row level security;
alter table public.contacts force row level security;

revoke all on table public.contacts from anon;
revoke all on table public.contacts from authenticated;
revoke all on table public.contacts from public;

grant select, insert, update, delete on table public.contacts to authenticated;

create policy "contacts_select_own"
    on public.contacts
    for select
    to authenticated
    using (auth.uid() = owner_id);

create policy "contacts_insert_own"
    on public.contacts
    for insert
    to authenticated
    with check (auth.uid() = owner_id);

create policy "contacts_update_own"
    on public.contacts
    for update
    to authenticated
    using (auth.uid() = owner_id)
    with check (auth.uid() = owner_id);

create policy "contacts_delete_own"
    on public.contacts
    for delete
    to authenticated
    using (auth.uid() = owner_id);

create or replace function public.contacts_set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
    new.updated_at := clock_timestamp();
    return new;
end;
$$;

revoke all on function public.contacts_set_updated_at() from public;
revoke all on function public.contacts_set_updated_at() from anon;
revoke all on function public.contacts_set_updated_at() from authenticated;

drop trigger if exists contacts_set_updated_at on public.contacts;

create trigger contacts_set_updated_at
before update on public.contacts
for each row
execute function public.contacts_set_updated_at();
