-- Local only. Some blank images lack the hosted event trigger helper whose
-- EXECUTE grants the October hardening migration revokes. Never replace a
-- platform implementation or attach this sentinel to an event.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is null then
    execute $definition$
      create function public.rls_auto_enable() returns event_trigger
      language plpgsql set search_path = pg_catalog as $body$
      begin
        raise exception 'Sandbox prerequisite must never be invoked';
      end;
      $body$
    $definition$;
  end if;
end $$;
