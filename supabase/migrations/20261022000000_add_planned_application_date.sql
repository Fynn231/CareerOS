alter table public.applications
    add column if not exists planned_application_date date;
