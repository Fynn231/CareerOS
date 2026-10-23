-- LOCAL additive proposal. No policy/grant/trigger changes and no application event.
alter table public.applications
    add column discovery_source text,
    add column discovery_job_id text,
    add constraint applications_discovery_identity_check check (
        (discovery_source is null and discovery_job_id is null)
        or (
            discovery_source is not null and discovery_job_id is not null
            and (
                (discovery_source in ('greenhouse:cloudflare', 'greenhouse:figma')
                    and char_length(discovery_job_id) between 1 and 16
                    and discovery_job_id ~ '^[1-9][0-9]*$'
                    and discovery_job_id !~ '[^0-9]'
                    and case when discovery_job_id ~ '^[0-9]{1,16}$' then discovery_job_id::numeric <= 9007199254740991 else false end)
                or (discovery_source = 'lever:spotify'
                    and octet_length(discovery_job_id) = 36
                    and discovery_job_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
            )
        )
    ),
    add constraint applications_owner_discovery_identity_key
        unique (owner_id, discovery_source, discovery_job_id);
