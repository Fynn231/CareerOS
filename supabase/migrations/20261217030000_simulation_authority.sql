-- HELD. Local fictional portal only. These records cannot authorize real submissions.
begin;
create table public.simulation_grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  action text not null default 'fake_submit' check (action='fake_submit'),
  scope jsonb not null check (jsonb_typeof(scope)='object'),
  max_actions integer not null check (max_actions between 1 and 50),
  granted_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > granted_at),
  revoked_at timestamptz
);
create table public.simulation_audit (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  authorization_id uuid,
  application_id uuid,
  action text not null check (action in ('issue','revoke','fake_submit')),
  decision text not null,
  policy_versions jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);
create index simulation_audit_grant on public.simulation_audit(owner_id, authorization_id);
create unique index simulation_once on public.simulation_audit(owner_id,application_id)
  where action='fake_submit' and decision='reserved';
alter table public.simulation_grants enable row level security;
alter table public.simulation_grants force row level security;
alter table public.simulation_audit enable row level security;
alter table public.simulation_audit force row level security;
revoke all on public.simulation_grants, public.simulation_audit from public, anon, authenticated;
grant select on public.simulation_grants, public.simulation_audit to authenticated;
create policy grants_read on public.simulation_grants for select to authenticated using (owner_id=(select auth.uid()));
create policy audit_read on public.simulation_audit for select to authenticated using (owner_id=(select auth.uid()));

-- Only this narrow entry point can modify the ledger. Never accept an owner, policy,
-- clock, usage count, target URL, or outcome from the client. Denials commit as audit rows.
create function public.simulation_decision(
  p_action text, p_grant uuid, p_scope jsonb, p_limit integer, p_minutes integer,
  p_job uuid, p_document uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  claims jsonb := auth.jwt();
  g public.simulation_grants%rowtype;
  at_time timestamptz;
  reason text := 'denied';
  grant_id uuid := p_grant;
  versions jsonb;
  total integer;
  r record;
begin
  if caller is null or claims->>'role' is distinct from 'authenticated'
     or claims->>'sub' is distinct from caller::text
     or coalesce(claims->>'session_id','')='' or claims->>'is_anonymous' is distinct from 'false' then
    raise exception 'Owner session required';
  end if;
  if p_action is null or p_action not in ('issue','revoke','fake_submit') then
    raise exception 'Unknown simulation action';
  end if;
  if p_action <> 'issue' then
    select * into g from public.simulation_grants where id=p_grant and owner_id=caller for update;
  end if;
  at_time := clock_timestamp();
  versions := jsonb_build_object('core',1);
  for r in select distinct on (rule_id) * from public.operating_policy
    where owner_id=caller and effective_at<=at_time order by rule_id,version desc
  loop
    versions := versions || jsonb_build_object(r.rule_id::text,r.version);
    if p_action='fake_submit' and (r.application_id is null or r.application_id=p_job)
       and reason='denied' then
      if r.kind='hold' or (r.kind='resume' and r.subject is distinct from p_document::text)
        or (r.kind in ('field','credential') and not coalesce((
          select f.category=r.kind and f.provenance='owner_confirmed' and f.value ~ '[^[:space:]]'
          from public.candidate_facts f where f.owner_id=caller and f.key=r.subject
          order by f.revision desc limit 1),false))
      then reason := 'policy_block:' || r.rule_id || ':v' || r.version; end if;
    end if;
  end loop;
  if p_action='issue' then
    grant_id := null;
    reason := 'invalid_scope';
    if jsonb_typeof(p_scope)='object' and p_minutes between 1 and 60 and p_limit between 1 and 50 then
      select count(*) into total from jsonb_each_text(p_scope);
      if total between p_limit and 50 and not exists (
        select 1 from jsonb_each_text(p_scope) s where not exists (
          select 1 from public.application_resume_selections sel join public.applications a on a.id=sel.application_id
          where a.owner_id=caller and sel.owner_id=caller and a.stage='saved'
            and sel.application_id::text=s.key and sel.resume_document_id::text=s.value
        )
      ) then
        insert into public.simulation_grants(owner_id,scope,max_actions,granted_at,expires_at)
          values(caller,p_scope,p_limit,at_time,at_time+make_interval(mins=>p_minutes)) returning id into grant_id;
        reason := 'issued';
      end if;
    end if;
  elsif g.id is null then reason := 'no_authorization';
  elsif g.revoked_at is not null then reason := 'revoked';
  elsif g.expires_at<=clock_timestamp() then reason := 'expired';
  elsif p_action='revoke' then
    update public.simulation_grants set revoked_at=clock_timestamp() where id=g.id and owner_id=caller;
    reason := 'revoked';
  elsif p_job is null or not (g.scope ? p_job::text) then reason := 'not_in_batch';
  elsif p_document is null or g.scope->>p_job::text is distinct from p_document::text then reason := 'wrong_resume';
  elsif reason like 'policy_block:%' then null;
  elsif (select count(*) from public.simulation_audit where owner_id=caller and authorization_id=g.id
      and action='fake_submit' and decision='reserved') >= g.max_actions then reason := 'limit_reached';
  elsif exists (select 1 from public.application_events where owner_id=caller and application_id=p_job
      and kind in ('employer_receipt','portal_confirmation','rejection','offer')) then reason := 'already_processed';
  elsif not exists (select 1 from public.applications a join public.application_resume_selections s on s.application_id=a.id
      where a.id=p_job and a.owner_id=caller and s.owner_id=caller and a.stage='saved' and s.resume_document_id=p_document)
    or (select resume_document_id from public.application_events where owner_id=caller and application_id=p_job
        and kind='prepared' order by occurred_at desc,id desc limit 1) is distinct from p_document
    or (select kind from public.application_events where owner_id=caller and application_id=p_job
        and kind in ('blocker_opened','blocker_resolved') order by occurred_at desc,id desc limit 1)='blocker_opened'
    then reason := 'not_ready';
  elsif g.expires_at<=clock_timestamp() then reason := 'expired';
  else reason := 'reserved';
  end if;

  begin
    insert into public.simulation_audit(owner_id,authorization_id,application_id,action,decision,policy_versions)
      values(caller,grant_id,p_job,p_action,reason,versions);
  exception when unique_violation then
    reason := 'already_attempted';
    insert into public.simulation_audit(owner_id,authorization_id,application_id,action,decision,policy_versions)
      values(caller,grant_id,p_job,p_action,reason,versions);
  end;
  return jsonb_build_object('authorization_id',grant_id,'decision',reason,'policy_versions',versions);
end;
$$;
revoke all on function public.simulation_decision(text,uuid,jsonb,integer,integer,uuid,uuid) from public,anon;
grant execute on function public.simulation_decision(text,uuid,jsonb,integer,integer,uuid,uuid) to authenticated;
commit;
