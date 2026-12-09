-- ROLLBACK for 20261209000000_add_receipt_aware_records.sql. HELD: do not run without approval.
-- WARNING: permanently deletes every row in application_events (receipts, invites, blockers) and the
-- requisition_id / canonical_url / track values. Export first. Applications themselves are kept.
begin;
drop table if exists public.application_events;
drop index if exists public.applications_owner_employer_requisition_key;
alter table public.applications
    drop constraint if exists applications_requisition_id_check,
    drop constraint if exists applications_canonical_url_check,
    drop constraint if exists applications_track_check,
    drop column if exists requisition_id,
    drop column if exists canonical_url,
    drop column if exists track;
commit;
