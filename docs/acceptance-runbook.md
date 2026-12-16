# CareerOS acceptance: recovered source

Use the branch and durable path in HANDOFF.md. Do not operate on the dirty canonical checkout. No step below is evidence of a PASS until executed and recorded against the exact commit.

## Offline checks

```sh
npm ci
npm test
npm run lint
npm run build:webpack
npm run typecheck
npm run verify:build
```

Use Node 24+ (DOCX parsing uses node:zlib crc32). `verify:build` examines actual emitted CSS and invokes the real Webpack-bundled DOCX parser with fictional in-memory bytes. It has no authentication, HTTP, upload or hosted access. It is not browser acceptance. Run it after each production rebuild; it discovers the emitted module rather than pinning a chunk ID.

## Usable local preview, outside the restricted Work execution environment

After the build, on a host permitting local HTTP:

```sh
npm run start -- --hostname 127.0.0.1 --port 3210
```

Open http://127.0.0.1:3210. An unconfigured workspace must clearly report unavailable functionality; it must not substitute fictional data. To test private flows, use the intended project’s public URL/publishable key in ignored `.env.local`, then rebuild. Do not copy service-role keys, cookies, passwords or actual resumes into evidence.

The Work environment previously denied local-port binding (EPERM) and blocked browser file URLs. Do not switch browser surfaces or protocols to evade that denial. Use a normal supported local execution environment for the following real-browser steps.

## Hosted prerequisites: read only first

Run `scripts/acceptance-schema-readonly.sql` in the intended project's SQL editor. It returns metadata, policies and the one bucket configuration; it does not inspect user records. Record the project identity separately without credentials. Check policy expressions, not just names; a broader Storage SELECT/INSERT/DELETE policy can defeat an otherwise correct owner policy. Missing readback is UNKNOWN, not absent. This script deliberately applies no migration.

| Local migration | Required evidence |
| --- | --- |
| 20261015000000_create_applications | applications columns, owner policies, forced RLS and updated_at trigger |
| 20261020031500_harden_public_functions | fixed function search_path and RPC grants revoked |
| 20261021000000_add_application_followups | date/completion columns and completed-requires-date constraint |
| 20261021010000_create_contacts | contacts ownership policies and same-owner application FK; applications composite unique key |
| 20261021020000_create_resume_references | reference metadata, same-owner application FK and policies |
| 20261022000000_add_planned_application_date | nullable planned date |
| 20261022010000_create_resume_library | immutable document metadata, same-owner selection FKs, private 5 MiB PDF/DOCX bucket, folder-owner Storage policies |
| 20261022020000_add_application_discovery_identity | paired source identity check and per-owner unique identity |

The last two proposals were not freshly verified on the hosted project. Earlier migrations also require current readback. Do not reapply non-idempotent SQL from a missing migration-history entry. In particular, the resume-library migration intentionally rolls back if the bucket already exists: never overwrite or make that bucket public to get past this gate. Review exact SQL and obtain approval before hosted changes.

Auth configuration must allow the chosen local origin and `/auth/callback` redirect, with the project's actual email/password/confirmation behavior. Inspect before changing it. Account setup, test data and cleanup must use an explicitly approved disposable setup; never modify existing job applications for QA.

## Real application journey

Use a unique label such as `QA-20261024-<run>` and synthetic PDF/DOCX documents. Record exact fixture IDs privately, not tokens. Check new document loads, not just visible React state. No employer application or outreach should be sent.

| Step | Required observation |
| --- | --- |
| Sign in | Server-verified account; no user data before login; private responses are private/no-store |
| Discover | Real posting URL; inspect requirements manually; explicit Save/Add to Today; no fabricated eligibility |
| Today | Same saved record, planned date and posting after refresh; opening posting does not change stage |
| Prepare | Correct job context; qualification review says local/unsaved; no accidental stage write |
| Resume | Upload fictional PDF/DOCX; private preview/download; select version and refresh; stage remains saved |
| Confirm | Date and unchecked confirmation required; explicit submit changes saved→applied; tracker refresh matches |
| Repeat/stale tab | Never reset interview/offer/rejected stages to applied; an unknown result prompts readback, not blind retry |
| Contacts | Preparation link preselects only an owned application; manually create fictional contact, refresh/read back association |
| Follow-up | Schedule, refresh, complete/reopen/clear; Today application plan remains a separate concept |
| Operations | Opens signed in with your own records, not the fictional sample; counts match the tracker; only receipts and portal confirmations count as confirmed |
| Record event | Record an employer receipt, an invite with its own timezone, and a blocker on a fictional application; refresh and read back; a repeated reference says "already recorded", a reused reference on a different event is refused |
| Mark done | Mark an invite done on Today; it leaves the list, appears under Recently done, and Reopen brings it back; a rejected application shows no invites |
| Import | Preview a fictional list (nothing saved); save it; the same list again adds nothing; a row that needs review blocks the whole save |
| Export | Download my records from Operations; preview that file on the Import page with nothing invalid; restoring it into the same account adds nothing |
| Account isolation | Second test owner positively accesses own records/files, then cannot read/change first owner's application, contact, document or selection; anonymous denial also verified |
| Sign out | Private routes require login; no previously cached private data shown |
| Cleanup | Delete only the exact approved fictional records/files and verify absence; preserve all real records |

## Visual and usability acceptance

At desktop (1440×900), mobile (390×844) and narrow (320×568): check primary routes, no horizontal overflow, readable errors/empty states, mobile Menu/Escape, visible keyboard focus and skip link. Repeat with reduced motion. Inspect each of the three character cards, including face/crown/staff cropping and failed-image fallback; do not judge the full artwork image alone. Record load size and layout shift before optimizing the 3.1 MiB atlas. Verify Help/tutorial terminology against the actual account capabilities, including unavailable features.

Save PASS/FAIL/BLOCKED with commit, build ID, environment and screenshots where allowed. Passing unit tests or this runbook does not close authenticated/browser gates. Private beta remains unverified until the applicable journey, persistence and privacy checks pass.
