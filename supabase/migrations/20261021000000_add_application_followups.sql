-- Owner-private optional follow-up state. Existing rows start unscheduled.
-- Existing forced RLS, policies, privileges, and triggers are unchanged.
alter table public.applications
  add column follow_up_date date,
  add column follow_up_completed boolean not null default false,
  add constraint applications_follow_up_completed_requires_date
    check (not follow_up_completed or follow_up_date is not null);
