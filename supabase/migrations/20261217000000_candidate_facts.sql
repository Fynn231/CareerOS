-- HELD. Local sandbox only. Requires separate owner approval before hosted application.
begin;
create table public.candidate_facts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_-]{0,39}$'),
  revision integer not null check (revision > 0),
  previous_revision integer generated always as (nullif(revision - 1, 0)) stored,
  category text not null check (category in ('field','statement','tool','credential','planned')),
  value text not null check (length(btrim(value)) between 1 and 500 and value !~ '[[:cntrl:]]'),
  provenance text not null check (provenance in ('owner_confirmed','document','inferred')),
  created_at timestamptz not null default now(),
  primary key (owner_id, key, revision),
  foreign key (owner_id, key, previous_revision) references public.candidate_facts(owner_id, key, revision)
);
alter table public.candidate_facts enable row level security;
alter table public.candidate_facts force row level security;
revoke all on public.candidate_facts from public, anon, authenticated;
grant select, insert(owner_id,key,revision,category,value,provenance) on public.candidate_facts to authenticated;
create policy facts_read on public.candidate_facts for select to authenticated using (owner_id = (select auth.uid()));
create policy facts_add on public.candidate_facts for insert to authenticated with check (owner_id = (select auth.uid()));
commit;
