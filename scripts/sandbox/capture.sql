-- Disposable sandbox only. The ordinary authenticated INSERT policy still applies.
begin;
create function public.sandbox_capture_job(p_company text,p_role text,p_url text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  caller uuid:=auth.uid();
  job public.applications%rowtype;
  existing boolean;
begin
  if caller is null or p_url is null or p_url !~ '^https://[^[:space:]/?#@]+/'
    or p_company is null or p_role is null then raise exception 'Invalid capture'; end if;
  -- Serialize new captures for this owner. The UI's earlier duplicate preview
  -- cannot exclude another tab completing a save between the read and insert.
  perform pg_advisory_xact_lock(hashtextextended(caller::text,20261225));
  select * into job from public.applications where owner_id=caller
    and (posting_url=p_url or canonical_url=p_url) for update;
  existing:=found;
  if existing then
    if job.company<>p_company or job.role<>p_role or exists (
        select 1 from public.applications where owner_id=caller and id<>job.id
          and (posting_url=p_url or canonical_url=p_url)
      ) then raise exception 'Review existing records'; end if;
  else
    insert into public.applications(owner_id,company,role,stage,posting_url,canonical_url)
      values(caller,p_company,p_role,'saved',p_url,p_url) returning * into job;
  end if;
  return jsonb_build_object('id',job.id,'existing',existing,'owner_id',job.owner_id,
    'stage',job.stage,'posting_url',job.posting_url);
end;
$$;
revoke all on function public.sandbox_capture_job(text,text,text) from public,anon;
grant execute on function public.sandbox_capture_job(text,text,text) to authenticated;
commit;
