-- HELD. Local sandbox review only. No hosted changes or automatic registration.
-- Move the same exact allowlist into a database-managed relation. A session
-- that can add an application cannot add a board, including via direct SQL.
begin;
create table public.discovery_board_keys (
  source text primary key check (
    source ~ '^(greenhouse|lever):[a-z0-9][a-z0-9_-]{0,62}$'
    and source !~ '[^a-z0-9:_-]'
  )
);
revoke all on public.discovery_board_keys from public,anon,authenticated;
insert into public.discovery_board_keys(source) values
  ('greenhouse:cloudflare'),('greenhouse:figma'),('lever:spotify');
alter table public.discovery_board_keys enable row level security;
alter table public.discovery_board_keys force row level security;

-- The FK retains the literal membership requirement. Provider checks still
-- enforce the paired columns, safe integer range and lowercase Lever UUID.
alter table public.applications add constraint applications_registered_board_fk
  foreign key(discovery_source) references public.discovery_board_keys(source);
alter table public.applications drop constraint applications_discovery_identity_check,
  add constraint applications_discovery_identity_check check (
    (discovery_source is null and discovery_job_id is null)
    or (discovery_source is not null and discovery_job_id is not null and (
      (discovery_source like 'greenhouse:%'
        and char_length(discovery_job_id) between 1 and 16
        and discovery_job_id ~ '^[1-9][0-9]*$'
        and discovery_job_id !~ '[^0-9]'
        and case when discovery_job_id ~ '^[0-9]{1,16}$' then discovery_job_id::numeric <= 9007199254740991 else false end)
      or (discovery_source like 'lever:%'
        and octet_length(discovery_job_id)=36
        and discovery_job_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    ))
  );
commit;
