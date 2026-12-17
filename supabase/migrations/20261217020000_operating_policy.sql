-- HELD. Local sandbox only. No hosted application without separate approval.
begin;
create table public.operating_policy (
  owner_id uuid not null references auth.users(id) on delete cascade,
  rule_id uuid not null default gen_random_uuid(),
  version integer not null check (version > 0),
  supersedes integer generated always as (nullif(version - 1, 0)) stored,
  instruction text not null check (length(btrim(instruction)) between 1 and 300),
  effective_at timestamptz not null default now(),
  -- An opaque scope survives deletion of a job without deleting policy history.
  application_id uuid,
  kind text not null check (kind in ('hold','field','credential','resume','disabled')),
  subject text not null,
  constraint operating_subject check (case
    when kind in ('hold','disabled') then subject = ''
    when kind = 'resume' then subject = (subject::uuid)::text
    else subject ~ '^[a-z][a-z0-9_-]{0,39}$' end),
  primary key(owner_id,rule_id,version),
  foreign key(owner_id,rule_id,supersedes) references public.operating_policy(owner_id,rule_id,version)
);
alter table public.operating_policy enable row level security;
alter table public.operating_policy force row level security;
revoke all on public.operating_policy from public, anon, authenticated;
grant select, insert(owner_id,rule_id,version,instruction,application_id,kind,subject)
  on public.operating_policy to authenticated;
create policy policy_read on public.operating_policy for select to authenticated using (owner_id = (select auth.uid()));
create policy policy_add on public.operating_policy for insert to authenticated
  with check (owner_id = (select auth.uid()) and (application_id is null or exists
    (select 1 from public.applications a where a.id = application_id and a.owner_id = (select auth.uid()))));
commit;
