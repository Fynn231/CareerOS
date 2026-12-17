-- HELD. Local sandbox only. Hosted application needs separate approval.
begin;
create function public.import_application_records(app_rows jsonb, event_rows jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  caller uuid := auth.uid();
  apps_written integer;
  events_written integer;
begin
  if caller is null or jsonb_typeof(app_rows) is distinct from 'array'
      or jsonb_typeof(event_rows) is distinct from 'array'
      or jsonb_array_length(app_rows) > 5000 or jsonb_array_length(event_rows) > 10000 then
    raise exception 'Invalid import batch';
  end if;
  if exists (select 1 from jsonb_array_elements(app_rows || event_rows) as row_data
             where row_data->>'owner_id' is distinct from caller::text) then
    raise exception 'Invalid import owner';
  end if;

  -- No conflict skipping. Any failed row must abort both sets of inserts.
  insert into public.applications(id, owner_id, company, role, stage, track, requisition_id, canonical_url)
    select a.id, caller, a.company, a.role, a.stage, a.track, a.requisition_id, a.canonical_url
    from jsonb_to_recordset(app_rows) as a(id uuid, company text, role text, stage text,
      track text, requisition_id text, canonical_url text);
  get diagnostics apps_written = row_count;

  insert into public.application_events(owner_id, application_id, kind, source, occurred_at, dedupe_key,
      deadline_at, deadline_tz, resume_version_label, detail)
    select caller, e.application_id, e.kind, 'import', e.occurred_at, e.dedupe_key,
      e.deadline_at, e.deadline_tz, e.resume_version_label, e.detail
    from jsonb_to_recordset(event_rows) as e(application_id uuid, kind text, occurred_at timestamptz,
      dedupe_key text, deadline_at timestamptz, deadline_tz text, resume_version_label text, detail jsonb);
  get diagnostics events_written = row_count;

  if apps_written <> jsonb_array_length(app_rows) or events_written <> jsonb_array_length(event_rows) then
    raise exception 'Incomplete import';
  end if;
  return jsonb_build_object('applications', apps_written, 'events', events_written);
end;
$$;
revoke all on function public.import_application_records(jsonb,jsonb) from public, anon;
grant execute on function public.import_application_records(jsonb,jsonb) to authenticated;
commit;
