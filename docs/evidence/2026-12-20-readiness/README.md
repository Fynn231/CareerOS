# CareerOS readiness review · December 20, 2026

Phase 4 remains open. The last locally visible main is `08091cf55dfc65cef894dc3fd30027f2343b43b4` (PR 48). GitHub DNS failed during this session. Compare the remote branch before opening any review. See [the preceding 26 branches](../2026-12-18-relay/README.md) for the baseline, earlier evidence and remaining beta criteria.

| Local branch | Parent | Head | Review focus |
| --- | --- | --- | --- |
| astra/atomic-readiness | 6c3cfc2 | c64168988cc206cd392ddb4b6aad1b084e38bba9 | HELD SQL, invoker permissions, validation and repeat writes |
| astra/field-review | c641689 | 0531f2df2c0f3c3212ceb7435f54af3b49306100 | Checklist reset, stale queues, denial and retry, browser assertions |
| astra/dec20-relay | 0531f2d | Documentation tip | Run log, spec status, acceptance steps and evidence |

## What changed

Two tabs could disagree about the résumé or facts while Prepare was saving. The old action checked the owner and reviewed data but made its final read and insert in separate requests. Even its repeat path could claim success during a conflicting edit.

The new database function checks the owner through the session, locks the saved job and matching selection and document, then reads current facts and instructions under a transaction lock shared with revision writers. It checks blockers and outcomes before returning an existing mark. The server still checks origin, identity, required questions and personal completion of legal items. The database does not inspect an employer site or verify what a person typed there. A mark grants no permission.

New marks keep the required field names and revisions in the private event alongside rule references. The form answers stay out of the event. Correcting a reviewed field removes the affected job from Ready and restores the names in Prepare with both human checks cleared. An unrelated correction leaves the job alone. Legacy marks have no field history to reconstruct. An owner can edit the checklist because the employer form is not available to the application. Standing policy requirements still apply independently.

The disposable portal rechecks revisions within the submission transaction. A stale review leaves a denial in the audit with no receipt or reservation. A new review can use the original, still-valid one-attempt permission. The fixture remains outside hosted migrations. All seven migrations remain HELD. Do not deploy the action without its database function.

## Verification

See [the gate extract](gates.txt) for the integrated code commit. Results do not cover every intermediate branch.

| State | Finding |
| --- | --- |
| Local | 891/891 tests in 141 files. Lint, typecheck, browser runner syntax and four rendered PDF fixtures passed. Both required builds stopped when the Turbopack CSS worker could not bind a port. Diagnostic Webpack server and Pages builds, CSS and DOCX checks passed. |
| CI | No push or PR. Remote result unknown. |
| Deploy | None. No hosted schema changes. |
| Production | Unverified. No production access, real data, outbound action or real permission. |

The SQL suite replays migrations in PGlite with synthetic Auth and Storage contracts. The action tests commit a conflicting change after the initial reads and before the database decision. This covers stale reads, including the repeat path. It does not exercise concurrent PostgreSQL connections, network isolation, GoTrue, PostgREST, Storage or real browser tabs. The first focused run caught a trigger intercepting a row-level security denial. The corrected trigger locks the caller and leaves the original policy and test intact.

Docker was unavailable. Local HTTP and child process binding were denied. Playwright could not launch Chromium. About 4 GB were free at preflight. The new browser checks are unexecuted, including the added correction screenshot. No new desktop, tablet, phone, axe or human accessibility result is claimed.

## Resume on a capable host

Use a fresh directory beside the bundle. The bundle clone's origin is local. Keep the actual GitHub checkout separate.

```sh
git clone -b astra/dec20-relay CareerOS-2026-12-20.bundle CareerOS-review-20
cd CareerOS-review-20
git fsck --full
git rev-parse origin/astra/field-review
git diff --stat 0531f2d HEAD
git switch --detach 0531f2df2c0f3c3212ceb7435f54af3b49306100
```

1. Fetch and verify GitHub main separately, check for Claude's findings and compare with 08091cf. Preserve every reviewed commit. Reconcile changes on new branches. Never overwrite an existing branch or push to main.
2. Verify at least 10 GB free before starting Docker. Check Docker, Supabase, loopback binding, worker binding, Playwright and Chromium. Use the lockfile on a clean checkout. Run tests, lint, typecheck, default build and default Pages build on each exact proposed head before any push. Recheck after retargeting.
3. Follow [local beta acceptance](../../acceptance-runbook.md#local-beta-acceptance--2026-12-20) with fictional accounts. Run the multi-tab cases on separate connections. Verify that the browser sends JSON arguments through PostgREST and that only the owner can see the mark. Preserve sanitized captures and logs outside disposable service directories. Only the owner can issue simulation permissions. No real portal is in scope.
4. Open small stacked PRs only after the gates pass. Leave merging to independent review. Keep Phase 5 closed until Phases 0–4 have merged. Hosted application and deploys require separate authorization.
