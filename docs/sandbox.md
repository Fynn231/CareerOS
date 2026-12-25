# Disposable CareerOS sandbox

Use a clean worktree on a machine with Node 24+, Supabase CLI, local Docker, loopback HTTP and no forwarded ports. Keep the Docker services private to the machine. No hosted project or link is involved. Only use fictional data. The project name `careeros-astra-fictional` and ports 55420–55424 are reserved for this disposable instance.

1. Install dependencies with `npm ci`. Do not copy an existing environment file.
2. Run `npm run sandbox:reset`. This recreates **all data in the named disposable Docker project**. The script stages a fresh CLI directory, uses a local Docker context, runs the checked-in migrations in order, then signs up two fictional accounts with ordinary public-client privileges. It checks the owner and downloads each private PDF for byte comparison. It never needs a service key. If a run fails, discard the partial sandbox. Keep the printed CLI directory for shutdown.
3. Run `npm run sandbox:dev`. Visit http://127.0.0.1:3102/login. The two fixture addresses are river@example.test and robin@example.test. Their randomly generated passwords are in the ignored, owner-readable `.env.sandbox` in that order. Do not print this file, log requests, save browser sessions, or take screenshots of credentials. Use a separate browser profile for each account.
4. Follow [the acceptance runbook](acceptance-runbook.md). Each account starts with two roles, one prepared event, one pending submission, one contact, a PDF and a saved selection. Neither submission is confirmed. Sign out before switching accounts.
5. Stop the dev server, then run `supabase stop --workdir <printed-directory> --no-backup` to discard the disposable services. Remove only the generated `.env.sandbox` before resetting. Do not use db push, link, or a hosted URL.

## Offline verification

Run `npm test -- tests/sql/sandbox.test.ts`. This creates two fresh in-memory PostgreSQL databases with PGlite, supplies minimal Auth and Storage schema contracts, applies the original SQL files and uses the same fictional seed. Owner queries run as authenticated, with separate anonymous denial checks. The test exercises PostgreSQL policies and constraints. It cannot attest to Supabase Auth, HTTP, actual Storage services or browser behavior.

The local-only prerequisite supplies a fail-closed event-trigger function **only when absent** because the existing October hardening migration revokes its grants unconditionally. It never installs a trigger or modifies an existing definition. Keep it outside the hosted migration path.

## Browser evidence

On a loopback-capable host with Playwright and Chromium installed, use a clean committed worktree. Start a fresh sandbox and run `npm run sandbox:browser` from a second terminal in the same directory. Playwright is optional and must be resolvable from the project. The runner does not install software, use a saved browser profile, or connect to third-party boards. It requires the sandbox notice before entering generated credentials. Use only the disposable seed. The flow writes fictional records and needs a fresh reset before repeating.

Review the new directory in `docs/evidence` before sharing or committing. An interrupted capture without its final README is incomplete. A nonzero exit requires investigation. The assertions exercise signed-in persistence and receipt status. Screenshots alone do not establish contrast, zoom, keyboard operability, screen reader quality, or owner approval.

## Additional local fixtures

Reset stages the capture and portal functions from `scripts/sandbox/capture.sql` and `scripts/sandbox/portal.sql` only in the disposable project. They stay outside the hosted migration directory. The capture route needs a fresh reset after upgrading. Follow [job capture](job-capture.md) for the separate Chrome popup check. The browser runner opens a review URL directly. Its two-tab check exercises stale client state, not simultaneous database transactions.

## Guest continuity

On the sandbox login page choose **Start as guest** in a separate, signed-out browser. Save a fictional listing to Today, open the tracker and attach an unused address under `example.test`. The disposable project enables anonymous access and manual identity linking. Keep the guest session open until the provider has verified the email. If verification is pending, use the local mail viewer on port 55424 and refresh. Set a unique sandbox password only after verification. Sign out, sign in with the new address, and reopen the original listing. Signing out before setup finishes may lose guest access.

The [Supabase identity conversion flow](https://supabase.com/docs/guides/auth/auth-anonymous) preserves the current account rather than transferring records. CareerOS checks the original user ID after each change. A different account, unverified email or uncertain read cannot complete setup. No account merge or real email delivery is supported in this sandbox. Passwords for automated signup and conversion are generated alongside the seed in the ignored environment file. The optional browser runner checks an ordinary signup and the original role URL after guest conversion.

## Recovery and accessibility checks

Use a fresh disposable account under example.test. After signing out, request a password link under **Forgot password?**. Open the local mail viewer at http://127.0.0.1:55424 in the same browser profile. Follow only the local Auth link for that request. Confirm the login address bar contains no code after the redirect. Mismatched passwords must fail. Matching passwords should allow a fresh sign-in, and the old password and reused link should fail. Try the link in a separate clean profile before consuming it. It must fail without the original verifier. Never save a screenshot of the mail viewer, callback, credentials or local settings.

With the optional Playwright axe integration installed use `CAREEROS_AXE=1 npm run sandbox:browser` for per-route WCAG A and AA checks. The report records rule IDs, counts and incomplete checks only. Verify the marked items manually. Keep a private copy of the evidence outside the disposable checkout. Complete the separate keyboard, screen reader, forced colors and 200% zoom checklist.

Before reset, verify at least 10 GB free and stop any earlier **disposable** project with its own printed workdir. A reused stack can leave a partial seed. Never proceed from a failed reset. For interrupted image pulls with a missing parent or executable format error, identify the affected image and have the host operator replace only that image after confirming no other project needs it. Keep image pulls running to completion.

## PDF review

On macOS with Command Line Tools, run `node scripts/sandbox/pdf-check.mjs`. This renders four fixed fictional PDFs with Core Graphics and compares extracted PDFKit text. It checks a known page, ink at the margin, a silent text substitution and an off-page blank render. It does not inspect personal files or approve a document.

In Prepare, select and save a fictional PDF. Open the rendered version and compare its text, page breaks, links, claims and dates before approving. Reload and verify that the reviewed fingerprint matches. Save a different PDF and verify that no approval transfers. Choose the prior review, save the selection and check it again. The server rehashes the stored file when approving. Deleting a document leaves a review fingerprint, never a recoverable copy. The optional self-review weights apply only after owner review.
