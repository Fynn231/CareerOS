-- HELD. Local sandbox review only. No hosted application.
begin;
-- Preserve the review fingerprint after an owner deletes a file. Never imply
-- that a deleted file can still be chosen or recovered from this history.
create table public.resume_reviews (
  owner_id uuid not null default auth.uid(),
  application_id uuid not null,
  revision integer not null check (revision > 0),
  document_id uuid not null,
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  reviewed_at timestamptz not null default now(),
  primary key (owner_id,application_id,revision),
  foreign key (application_id,owner_id) references public.applications(id,owner_id) on delete cascade
);
alter table public.resume_reviews enable row level security;
revoke all on public.resume_reviews from public, anon, authenticated;
grant select on public.resume_reviews to authenticated;
grant insert(application_id,revision,document_id,digest) on public.resume_reviews to authenticated;
create policy review_read on public.resume_reviews for select to authenticated using(owner_id=auth.uid());
create policy review_create on public.resume_reviews for insert to authenticated with check(owner_id=auth.uid());

create function public.check_resume_review() returns trigger language plpgsql
security invoker set search_path = '' as $$
begin
  -- Lock the selection while checking its fingerprint. Concurrent inserts for
  -- the same expected revision also collide on the primary key.
  perform 1 from public.application_resume_selections s
    join public.resume_documents d on d.id=s.resume_document_id and d.owner_id=s.owner_id
    where s.owner_id=auth.uid() and s.application_id=new.application_id and d.id=new.document_id
      and d.sha256=new.digest and d.mime_type='application/pdf'
    for update of s;
  if not found or new.revision <> (select coalesce(max(revision),0)+1 from public.resume_reviews
    where owner_id=auth.uid() and application_id=new.application_id) then
    raise exception 'Review selection or revision changed';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_resume_review() from public, anon, authenticated;
create trigger check_resume_review before insert on public.resume_reviews
for each row execute function public.check_resume_review();
commit;
