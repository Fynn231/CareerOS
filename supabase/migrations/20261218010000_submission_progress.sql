-- HELD. Local only. Explicit reports earn progress without changing confirmation counts.
begin;
alter table public.applications add column reported_submission_date date;
create table public.submission_progress (
  owner_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null,
  identity_digest bytea not null,
  basis text not null check (basis in ('owner_report','employer_receipt','portal_confirmation')),
  points smallint not null default 20 check (points=20),
  credited_at timestamptz not null default now(),
  primary key(owner_id,application_id),
  unique(owner_id,identity_digest)
);
alter table public.submission_progress enable row level security;
revoke all on public.submission_progress from public, anon, authenticated;
grant select on public.submission_progress to authenticated;
create policy progress_read on public.submission_progress for select to authenticated using(owner_id=auth.uid());

-- Called only by these two fixed triggers. A client cannot choose points, owner
-- or timestamp. No retroactive awards for imports or generic stage changes.
create function public.credit_submission() returns trigger language plpgsql
security definer set search_path = '' as $$
declare
  job public.applications%rowtype;
  reason text;
  identity_key text;
begin
  if auth.uid() is null or new.owner_id is distinct from auth.uid() then return new; end if;
  if tg_table_name='applications' then
    if old.stage <> 'saved' or new.stage <> 'applied' or new.reported_submission_date is null
        or new.applied_date is distinct from new.reported_submission_date
        or new.reported_submission_date > (now() at time zone 'America/New_York')::date then
      return new;
    end if;
    job := new;
    reason := 'owner_report';
  else
    if new.kind not in ('employer_receipt','portal_confirmation') or new.source <> 'manual' then return new; end if;
    select * into job from public.applications where id=new.application_id and owner_id=auth.uid();
    if not found then return new; end if;
    reason := new.kind;
  end if;
  if job.track <> 'main' then return new; end if;
  identity_key := case
    when job.requisition_id is not null then jsonb_build_array('req',lower(btrim(job.company)),lower(btrim(job.requisition_id)))::text
    when job.canonical_url is not null then 'url:' || job.canonical_url
    when job.discovery_job_id is not null then jsonb_build_array('feed',job.discovery_source,job.discovery_job_id)::text
    when job.posting_url is not null then 'url:' || split_part(split_part(job.posting_url,'?',1),'#',1)
    else 'job:' || job.id::text end;
  insert into public.submission_progress(owner_id,application_id,identity_digest,basis)
    values (auth.uid(), job.id, sha256(convert_to(identity_key,'UTF8')),reason)
    on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.credit_submission() from public, anon, authenticated;
create trigger report_progress after update of reported_submission_date on public.applications
  for each row execute function public.credit_submission();
create trigger receipt_progress after insert on public.application_events
  for each row execute function public.credit_submission();
commit;
