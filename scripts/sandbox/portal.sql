-- FICTIONAL LOCAL SANDBOX ONLY. Never include in the hosted migration chain.
begin;
create table public.sandbox_receipts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  application_id uuid not null,
  authorization_id uuid not null references public.simulation_grants(id),
  document_id uuid not null,
  version_label text not null,
  digest text not null,
  city_revision integer not null,
  policy_versions jsonb not null,
  submitted_at timestamptz not null default clock_timestamp(),
  captured_at timestamptz,
  foreign key(application_id,owner_id) references public.applications(id,owner_id) on delete cascade,
  unique(owner_id,application_id)
);
alter table public.sandbox_receipts enable row level security;
revoke all on public.sandbox_receipts from public, anon, authenticated;
grant select on public.sandbox_receipts to authenticated;
create policy sandbox_receipts_read on public.sandbox_receipts for select to authenticated using(owner_id=auth.uid());

-- No URL, arbitrary form text, receipt ID or owner is accepted. The local form
-- requires an approved PDF and a current confirmed city. Store references only.
create function public.sandbox_submit(p_job uuid,p_grant uuid,p_document uuid,p_digest text,p_city_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  doc public.resume_documents%rowtype;
  city public.candidate_facts%rowtype;
  receipt uuid;
  verdict jsonb;
  problem text;
begin
  if caller is null then raise exception 'Owner required'; end if;
  perform 1 from public.applications where id=p_job and owner_id=caller and track='main'
    and posting_url is null and (
      (company='Copper Kite Observatory' and role='Operations analyst' and requisition_id='CK-41') or
      (company='Paper Comet Transit' and role='Infrastructure associate' and requisition_id='PC-27')
    ) for update;
  if not found then problem:='unknown_fixture'; end if;
  perform 1 from public.application_resume_selections where application_id=p_job and owner_id=caller for update;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 20261220));
  if problem is null and not public.review_fields_current((
    select coalesce(detail->'fields','{}') from public.application_events
    where owner_id=caller and application_id=p_job and kind='prepared'
    order by occurred_at desc,id desc limit 1
  )) then problem:='review_fields'; end if;
  select * into city from public.candidate_facts where owner_id=caller and key='city' order by revision desc limit 1;
  select * into doc from public.resume_documents where owner_id=caller and id=p_document for share;
  if problem is null and (city.revision is null or city.revision is distinct from p_city_revision
     or city.provenance<>'owner_confirmed' or city.category<>'field' or city.value !~ '[^[:space:]]') then
    problem:='review_city';
  end if;
  if problem is null and (doc.id is null or doc.mime_type<>'application/pdf' or doc.sha256 is distinct from p_digest
    or not coalesce((select r.document_id=doc.id and r.digest=doc.sha256 from public.resume_reviews r
      where r.application_id=p_job and r.owner_id=caller order by r.revision desc limit 1),false)) then
    problem:='review_pdf';
  end if;
  -- Roll back a reservation if the form itself was invalid. Preserve a denial
  -- with the exact policy snapshot, without spending an attempt.
  begin
    verdict:=public.simulation_decision('fake_submit',p_grant,'{}',0,0,p_job,p_document);
    if verdict->>'decision' is distinct from 'reserved' then return verdict; end if;
    if problem is not null then raise exception using errcode='P0701'; end if;
    insert into public.sandbox_receipts(owner_id,application_id,authorization_id,document_id,
      version_label,digest,city_revision,policy_versions)
      values(caller,p_job,p_grant,p_document,doc.version_label,doc.sha256,city.revision,verdict->'policy_versions')
      returning id into receipt;
    update public.applications set stage='applied',applied_date=(now() at time zone 'America/New_York')::date
      where id=p_job and owner_id=caller and stage='saved';
    if not found then raise exception 'Job changed'; end if;
  exception when sqlstate 'P0701' then
    insert into public.simulation_audit(owner_id,authorization_id,application_id,action,decision,policy_versions)
      values(caller,p_grant,p_job,'fake_submit',problem,verdict->'policy_versions');
    return jsonb_build_object('decision',problem);
  end;
  return jsonb_build_object('decision','pending','receipt',receipt);
end;
$$;

-- A separate, retryable capture of evidence. This cannot initiate a submission.
create function public.sandbox_capture(p_receipt uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  evidence public.sandbox_receipts%rowtype;
  claims jsonb := auth.jwt();
begin
  if auth.uid() is null or claims->>'role' is distinct from 'authenticated'
    or claims->>'sub' is distinct from auth.uid()::text or claims->>'is_anonymous' is distinct from 'false'
    or coalesce(claims->>'session_id','')='' then raise exception 'Owner session required'; end if;
  select * into evidence from public.sandbox_receipts where id=p_receipt and owner_id=auth.uid() for update;
  if not found then raise exception 'Receipt unavailable'; end if;
  if evidence.captured_at is null then
    insert into public.application_events(owner_id,application_id,kind,dedupe_key,resume_document_id,resume_version_label)
      values(auth.uid(),evidence.application_id,'portal_confirmation','fictional:'||evidence.id,
        evidence.document_id,evidence.version_label);
    update public.sandbox_receipts set captured_at=clock_timestamp() where id=p_receipt;
  end if;
  return evidence.id;
end;
$$;
revoke all on function public.sandbox_submit(uuid,uuid,uuid,text,integer),public.sandbox_capture(uuid) from public,anon;
grant execute on function public.sandbox_submit(uuid,uuid,uuid,text,integer),public.sandbox_capture(uuid) to authenticated;
commit;
