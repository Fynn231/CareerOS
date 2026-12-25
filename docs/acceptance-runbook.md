# CareerOS acceptance: recovered source

Use the branch and durable path in HANDOFF.md. Do not operate on the dirty canonical checkout. No step below is evidence of a PASS until executed and recorded against the exact commit.

## December 25 candidate

Use [the December 25 bundle and exact branch order](evidence/2026-12-25-review/README.md) to resume this candidate. Verify current main first. Run tests, lint, typecheck, the default build and the default Pages build on each proposed head. Webpack and the offline checks below provide additional diagnostics.

On a capable host, follow [sandbox setup](sandbox.md) and preserve only fictional, sanitized evidence. Test each of these paths on a fresh seed where necessary.

1. Run the browser journey with axe enabled. Confirm the second Prepare tab rejects the stale city revision. Confirm the Operations comparison links to the owned application, the directory leaves an unknown email empty, and an edited captured role appears exactly once in the export only after Save. Inspect the 20 routes at 1440, 768, 390 and 320 pixels. Check keyboard, zoom, contrast and screen reader behavior separately.
2. Follow [the popup checklist](job-capture.md). Open the same fictional URL in two review tabs and save concurrently. Check for one saved row, zero receipts and no extra XP. Repeat in the second account and check isolation. Repeat with conflicting titles and verify the existing row stays unchanged.
3. For the reverse lock test, use two independent disposable PostgreSQL sessions with the same fictional authenticated role and owner. Start with a saved job, the selected document, a confirmed city and no blocking rule. Retain the current fields and rule versions. In A append a corrected city revision inside an open transaction. In B call `record_prepared` using the retained versions. Verify B is waiting on A through `pg_blocking_pids` before committing A. Require B to return `changed` and no new prepared event. Repeat with fresh versions and require a single event with the updated city revision. Never substitute a superuser call or an elapsed-time guess for this check.
4. With a human owner managing the fictional permission, test an expired grant through local Auth and verify denial without a pending attempt or receipt. For an authorized fictional submission, verify pending status, capture one receipt and refresh twice. Check one confirmation, one XP award and persistence after sign-in. No runner may mint its own permission. A disabled preview button alone does not verify this path.

Keep [board registration](discovery-boards.md) and [release checks](pages-acceptance.md) independent. No live source, permission, hosted migration, deployment or outbound operation is authorized by this checklist.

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

## Local beta acceptance · 2026-12-20

Use [the relay report](evidence/2026-12-20-readiness/README.md) for the exact code commit. These checks use **only** the disposable loopback stack and override previous hosted preview instructions for this sprint. Read [sandbox setup](sandbox.md) first. Keep credentials, raw HTTP traces and local settings out of evidence. Never let the runner grant itself authority.

1. Verify the commit and clean tree. Run all five gates on that exact head. If a source change is needed, commit it and start a new evidence directory. Stop earlier disposable services with their own printed workdir. Check disk before reset.
2. Run the scripted journey with axe. It checks a seeded sign-in, saving and duplicate focus, unverified posting citations, uploaded bytes, confirmed facts, instruction hold and correction, good and bad drafts, owner questions, document switches and the assisted preview stop. It also covers the manual report and separate receipt, XP, CSV preview, a fresh account, quick start and guest conversion. Keep the actual evidence outside disposable directories. Check the screenshot inventory for every width. An interrupted run is incomplete.
3. Use a separate fresh fixture for the owner-operated portal pass. Sign in to a non-guest fictional account, open Discover, add Copper Kite to Today and check the saved description in Qualification. A typed excerpt alone leaves requirements unknown. Confirm a fictional city as a field named city. Choose the seeded PDF in Prepare, save, inspect its rendering and compare extracted text. Only the person reviewing may approve. Enter `city` under Required fact names. Complete the checklist, then mark ready.

   - In a second tab, correct the city and confirm it. Reload Operations and Today. The saved job should leave Ready and link to Review facts. An unrelated job should keep its status. Check that the old review can no longer initiate a fictional attempt.
   - Follow Review facts. The city key must remain visible, both human checks must be blank and the mark button must be unavailable. Finish both checks again. After reload only the newest mark should control the status.
   - Repeat with two tabs on a new saved job. Change the selection or add a hold in the second tab before marking in the first. A stale request must leave no new mark. Resolve the hold and repeat with identical current reviews in both tabs. Check for one new event across both requests, then verify the retry does not add another. Record timings, outcomes and redacted event counts. Keep Auth cookies and answers out of evidence.
4. Open Simulation permissions. Preview the filled form. Check city, job and exact version. With no permission the submit button must stay disabled. Verify there is no receipt or progress change. Capture the before state.
5. The signed-in owner controls the next step. If they choose to exercise it, issue a short local permission for just that job and file. Test revocation before attempting. Confirm the revoked entry cannot act. Repeat with an expired fixture. Try a changed file and a policy hold. Verify denials in Activity for server attempts. A failed item must leave another eligible one usable. Do not provide the builder with an owner session.
6. For an owner-approved local attempt, select the exact active permission, review and select the fictional item and submit locally once. Verify Pending in Operations and no new credit before evidence. Reload before capture to simulate an interrupted response. Check the persisted receipt in Simulation, then record that receipt and verify Confirmed and exactly 20 new XP. Repeat capture in two tabs. Only one confirmation and one award may exist. Add a rejection and verify credit remains. Confirm a different owner sees neither the private receipt nor the job.
7. Sign out, sign back in, verify the stored facts, selections, approval history, evidence, counts and outcome grouping. Check sign-in recovery separately using the disposable local mail viewer. Complete the human accessibility checklist, inspect all interaction captures and record visual approval separately. Stop the disposable services. Never infer CI, deploy or production results from this pass.
