-- HELD. Local review only. Requires separate approval before hosted application.
begin;
-- A row lock on the last revision cannot prevent appending the next one.
-- Serialize with fact and rule writers, including the first rule for an account.
create function public.serialize_review_change() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  -- Lock only the caller. A forged owner cannot block another account and
  -- the existing INSERT policy still rejects the row.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 20261220));
  return new;
end;
$$;
revoke all on function public.serialize_review_change() from public,anon,authenticated;
create trigger serialize_fact before insert on public.candidate_facts
  for each row execute function public.serialize_review_change();
create trigger serialize_rule before insert on public.operating_policy
  for each row execute function public.serialize_review_change();

create function public.review_fields_current(p_fields jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  if auth.uid() is null or jsonb_typeof(p_fields) is distinct from 'object' then return false; end if;
  return not exists (
    select 1 from jsonb_each(p_fields) item
    left join lateral (
      select * from public.candidate_facts where owner_id=auth.uid() and key=item.key
      order by revision desc limit 1
    ) f on true
    where f.revision is null or to_jsonb(f.revision) is distinct from item.value
      or f.category<>'field' or f.provenance<>'owner_confirmed' or f.value !~ '[^[:space:]]'
  );
end;
$$;

-- Never accept owner, stage, label, timestamp or deduplication key from the client.
create function public.record_prepared(p_job uuid,p_document uuid,p_fields jsonb,p_rules jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare
  caller uuid := auth.uid();
  checked jsonb := '[]';
  previous public.application_events%rowtype;
  label text;
  r record;
  decision_time timestamptz;
begin
  if caller is null then raise exception 'Owner required'; end if;
  perform 1 from public.applications where owner_id=caller and id=p_job and stage='saved' for update;
  if not found then return 'changed'; end if;
  perform 1 from public.application_resume_selections
    where owner_id=caller and application_id=p_job and resume_document_id=p_document for share;
  if not found then return 'changed'; end if;
  select left(friendly_name || ' — ' || version_label,120) into label from public.resume_documents
    where owner_id=caller and id=p_document for share;
  if not found then return 'changed'; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 20261220));
  decision_time := clock_timestamp();
  if not public.review_fields_current(p_fields) then return 'changed'; end if;
  for r in select distinct on (rule_id) * from public.operating_policy
      where owner_id=caller and effective_at<=decision_time order by rule_id,version desc
  loop
    if r.application_id is not null and r.application_id<>p_job then continue; end if;
    if r.kind='hold' or (r.kind='resume' and r.subject<>p_document::text)
      or (r.kind in ('field','credential') and not coalesce((
        select f.category=r.kind and f.provenance='owner_confirmed' and f.value ~ '[^[:space:]]'
        from public.candidate_facts f where f.owner_id=caller and f.key=r.subject
        order by f.revision desc limit 1),false)) then return 'changed'; end if;
    checked := checked || jsonb_build_array(jsonb_build_object('ruleId',r.rule_id,'version',r.version));
  end loop;
  if checked is distinct from p_rules then return 'changed'; end if;
  if exists (select 1 from public.application_events where owner_id=caller and application_id=p_job
      and kind in ('employer_receipt','portal_confirmation','rejection','offer'))
    or (select kind from public.application_events where owner_id=caller and application_id=p_job
      and kind in ('blocker_opened','blocker_resolved') order by occurred_at desc,id desc limit 1)='blocker_opened'
    then return 'blocked'; end if;
  select * into previous from public.application_events
    where owner_id=caller and application_id=p_job and kind='prepared'
    order by occurred_at desc,id desc limit 1;
  if previous.occurred_at>=decision_time then return 'changed'; end if;
  if previous.resume_document_id=p_document and coalesce(previous.detail->'fields','{}')=p_fields
    then return 'already'; end if;
  insert into public.application_events(owner_id,application_id,kind,source,occurred_at,
    resume_document_id,resume_version_label,dedupe_key,detail)
    values(caller,p_job,'prepared','manual',decision_time,p_document,label,
      'prepared:'||p_job||':'||p_document||':'||gen_random_uuid(),
      jsonb_build_object('policy',checked,'fields',p_fields));
  return 'recorded';
end;
$$;
revoke all on function public.review_fields_current(jsonb),public.record_prepared(uuid,uuid,jsonb,jsonb) from public,anon;
grant execute on function public.review_fields_current(jsonb),public.record_prepared(uuid,uuid,jsonb,jsonb) to authenticated;
commit;
