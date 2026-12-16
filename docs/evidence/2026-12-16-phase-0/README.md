# Phase 0 acceptance evidence

Code under test: `d4f8680`. Baseline: `6c465e9`. Node 24.22.0. Fictional fixtures only. This directory records offline observations. It contains **no browser screenshots**. A browser run requires a separate evidence directory and a clean disposable backend.

## Reproduce

Run from the project root with lockfile dependencies installed.

```sh
npx vitest run tests/sql/sandbox.test.ts tests/sql/workspace-journey.test.ts tests/sql/file-journey.test.ts
npx vitest run lib/supabase/sandbox.test.ts app/login/guest-actions.test.ts
npx vitest run lib/records-export.test.ts lib/application-import.test.ts lib/import-plan.test.ts
```

| Acceptance step | Observed offline | What remains |
| --- | --- | --- |
| Fresh reset and isolation | Two independent PostgreSQL databases each replayed ten migrations. Each of two owners read only their rows and PDF bytes. Anonymous access failed. Wrong-owner writes and selection links failed. | Supabase CLI, actual service and API permissions |
| Sandbox network guard | Rejected hosted and deceptive URLs, noncanonical addresses and invalid flags. Feed, detail and qualification calls never reached fetch. | Live local server startup |
| Sign-in and guest | Mocked Auth checked missing sessions, new guest identity, local email verification, password setup and ID continuity. Nine guest cases passed. | Actual cookie lifecycle, ordinary signup, anonymous conversion and reauthentication |
| Discover and plan | Server action saved the fictional listing as saved for today. Duplicate requisition denied. Forged owner and stage fields had no effect. | Rendered job card and Today after refresh |
| Prepare | Missing choice refused. Different owner's document refused. Saved selection read back and a repeat prepared event was a no-op. | Visual review and qualification UI |
| Résumé | Actual multipart POST, GET and DELETE handlers passed with PDF and DOCX. Verified preview format, exact bytes, hash mismatch refusal, cross-owner and signed-out denial, private headers and selection cleanup. | Supabase Storage HTTP, native viewer and OS download |
| Tracker and contacts | Unchecked confirmation refused. Explicit report stayed pending. A stale form failed after interview. Linked contact read back. Follow-up set, completed, reopened and cleared without removing the application plan. | Browser refresh and interaction |
| Operations and Today | One receipt counted once. Reuse for a different event refused. Chicago 16:00 on 2027-01-12 became 22:00 UTC. Completed invite moved to done and returned on reopening. A separate blocker did not stop work. | Rendered queue, focus handling, live account readback |
| Import and export | Preview produced no writes, uncertain row prevented saving, second import did nothing. Export of an open manual blocker initially added an event. Four regression tests failed before the fix. Whole export now restores unchanged. | Browser download and import. Two inserts still lack atomicity |
| Cleanup | Both new versions deleted without losing the application. In-memory databases closed. | Reset disposable Docker services after real run |
| Visuals | No visual pass. No desktop, tablet, narrow mobile, keyboard, zoom, contrast, reduced motion or screen-reader claims. | Execute the [sandbox browser runner](../../sandbox.md) and manual [runbook](../../acceptance-runbook.md) |

The SQL adapter simulates a subset of the client query interface, provides verified-user doubles, and stores synthetic bytes in an RLS-protected test table. It executes real PostgreSQL statements and constraints. It cannot establish Auth, PostgREST or Storage compatibility. No hosted data, live discovery, external application, inbox, calendar, paid service or deployment was used.
