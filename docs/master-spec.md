# CareerOS master engineering specification

Status as of 2026-12-16, written against `main` after PR 32 (`d8d4c78`; 756 tests passing). This file is the single starting point for anyone
(a person, Claude, Codex, Astra or another agent) who builds on CareerOS. It says what exists, what does not, what is
forbidden without the owner's approval, and how to tell when something is done. Where it disagrees with a chat summary,
the repository wins; check with `git log` and the test suite.

Rule for every status below: **Built** means merged to `main` with automated tests. It does not mean verified against the
hosted database with a signed-in account, and it does not mean deployed. Those are tracked separately (section 9).

## 1. Product

CareerOS is a private job-search operating system wrapped in a progression game.

- **The game is the front door.** A recent graduate who struggles with consistency should be able to use it without
  knowing what an agent, API or orchestration framework is. One useful action first, no operations vocabulary.
- **Operations is the engine underneath.** Receipt-aware records, evidence, ranked next actions, résumé versioning and
  (later, gated) assisted submission. Power users toggle into it over the same records.
- **Credibility rule:** nothing is counted that cannot be shown. Only an employer receipt or a portal confirmation makes an
  application "confirmed". An application marked applied without evidence is "pending confirmation", never failed and never
  counted.

Public face: a credential-free static demo (`/`, `/quest`, `/tracker`, memory only, fictional data) linked from the owner's
portfolio. The private workspace (`/workspace/*`, `/login`, `/api/*`) is not part of the public build.

## 2. Non-negotiable boundaries

These bind every contributor, human or agent. They fall into three classes, defined in `docs/astra-handoff.md`:
**permanently prohibited** (never, even with approval), **restricted by default** (off until the owner creates a valid,
scoped, expiring authorization through a trusted channel; a public Markdown file is a record, never the authority), and
**permitted freely**. A builder can never authorize itself. Changing a rule needs the owner's explicit approval in chat.

1. **Outbound actions are off.** No sending, applying, messaging, inbox access or form submission to any third party.
2. **No hosted database change** (migration, policy, auth setting) without the owner's exact approval and a read-only schema
   check first.
3. **No deploy of the public demo** without approval. Pages deploy is a manual workflow.
4. **Autonomous submission is a later, gated phase.** It is proven first against a fake portal, then one real portal whose
   terms allow automation, with per-batch, revocable, expiring authorization.
5. **No email-code relay, CAPTCHA workaround or bot-detection evasion.** A human-only step becomes a blocker on that one
   application with the exact next action.
6. **No private data in public artifacts**: no real employers, applications, résumés, receipts or contact details in the
   repo, fixtures, screenshots or the static demo. Fixtures are fictional.
7. **No invented facts.** Form fields and cover-letter claims come only from owner-confirmed facts. A planned certification
   is never presented as earned. Dates and deadlines keep their own timezone and are never guessed.
8. **Fail closed.** If a load, match or check is uncertain, show it for review; never silently merge, count or submit.
9. **Never weaken a security control or skip a test to get green.**

## 3. Architecture summary

Next.js 16 (App Router, React 19, Tailwind 4), TypeScript, Supabase (Postgres, Auth, Storage, forced RLS), Vitest +
jsdom, server actions (`useActionState`). Read `node_modules/next/dist/docs/` before using an unfamiliar API: this Next
version has breaking changes.

- **Pure core in `lib/`** (no network, no database): records and status derivation, import planning, Today ranking,
  readiness gate, résumé selection, claim checker, authorization policy, execution engine. Unit tested.
- **Server-only loaders and actions** next to each route (`app/workspace/*/actions.ts`), guarded by owner and same-origin
  checks, writes through RLS.
- **Two builds:** `npm run build` (server, private workspace) and `npm run build:pages` (static public demo; hides
  `app/workspace`, `app/api`, `app/login`, `app/auth`, `proxy.ts`).
- **Data:** `applications`, `application_events` (append-only evidence), `application_resume_selections`,
  `resume_documents` (+ private Storage bucket), `resume_references`, `contacts`. Status is derived in code, not stored.
- Full detail: `docs/architecture.md`, `docs/receipt-aware-records.rollback.sql`, `docs/ci-notes.md`.

## 4. Feature status

### Local review stack · 2026-12-25

PR 49 merged the earlier work at 84f5b7a. The [December 25 review](evidence/2026-12-25-review/README.md) describes separate unpublished changes. Capture and contact lookup are local experiments. Operations compares fixed fictional inbox and calendar records without updating applications. The optional public board directory adds one HELD migration. No live source has been added. A Pages release comparison is ready for testing against an approved artifact. Release and hosted schema approval remain separate.

### Local review stack · 2026-12-20

This table describes unpublished changes over local base 08091cf. The original merged baseline follows. A local candidate still needs the exact-head gates, an independent review, a real sandbox run and owner approval for any hosted changes. See [current verification](evidence/2026-12-20-readiness/README.md) and [earlier review order](evidence/2026-12-18-relay/README.md).

| Area | State on this stack | Remaining verification |
| --- | --- | --- |
| Prepare and policy | Atomic readiness check, versioned facts and rules, claim review and stale field or résumé checks in Prepare, Operations, Today and fictional submission | PostgREST, parallel connections and real stale tabs |
| Import | One PostgreSQL transaction, including receipt records | PostgREST and real export round trip |
| Front door | Two display modes, original guides, quick start, ranked next step, keyboard recovery, isolated password reset | Desktop, tablet, phone, real local Auth and human accessibility |
| Drafts | Two offline mock planners, exact confirmed evidence, résumé comparison, separate advisory rubrics | Owner writing and PDF review. No real model or delivery |
| Qualification | Searchable source passages. Saved-only requirements stay unknown | Verify against a fictional job on the running stack |
| Progress and outcomes | Explicit report or receipt, 20 XP once per main-track application. Confirmed counts need evidence. Grouped milestones with a ten-record rate threshold | Review the held ledger and permission boundaries |
| Local simulation | Scoped grants, assisted stop, isolated SQL transaction, separate receipt capture and retry | Owner-operated fictional journey, concurrency, expiry and recovery. No real portal adapter |
| Release | Seven HELD migrations and a separate disposable fixture | No push, CI, deployment or production verification |

### Historical merged baseline at specification time

| Area | Status | Notes |
| --- | --- | --- |
| Quest/deck public demo | Built, deployed | Static, memory-only, fictional. Last deployed from `f958670`; later changes not redeployed. |
| Auth (email + password) | Built | Sign in/up, confirm password, show/hide, server-verified session. Not verified against hosted signup end to end. |
| Application tracker | Built | Stages, planned date, follow-ups. |
| Receipt-aware records and Operations | Built | Four separate counts, evidence, deduping by employer + requisition, side income excluded. |
| Record events | Built | Receipt, invite, reply, rejection, offer, blocker; deadline with its own timezone. |
| Per-application history page | Built | Timeline plus next step. |
| Today queue | Built | Ranked: interview/assessment with deadline first, "no deadline stated" shown honestly; Mark done. |
| Import preview and save | Built | CSV/JSON; exact, review, new, duplicate-receipt labels; two inserts, **not one transaction**. |
| Records export | Built | CSV that Import restores. |
| Job discovery | Built | Three configured employer boards (two Greenhouse, one Lever), relevance scoring, explicit Save/Add to Today. No Ashby or other providers. |
| Résumé library | Built | PDF/DOCX, immutable versions, private storage, skill tags. |
| Prepare + résumé selection | Built | Selection record with reason; job description; Mark ready to submit (stage `saved` only). |
| Qualification evidence | Built | Local review against a posting. |
| Contacts and follow-ups | Built | Manual CRM, follow-up queue. |
| Readiness gate (`lib/readiness-gate.ts`) | Built, **not wired** | Pure function; no UI or action calls it. |
| Candidate facts with provenance (`lib/candidate-facts.ts`) | Built, **not wired** | Same. No store or editor for facts yet. |
| Cover-letter claim checker (`lib/cover-letter-check.ts`) | Built, **not wired** | Flags unsupported claims; only imported by candidate-facts. |
| Authorization policy (`lib/authorization-policy.ts`) | Built, **not wired** | Per-batch, expiring, revocable; no table or UI. |
| Execution engine (`lib/execution-engine.ts`) | Built against a **fake** portal only | No real adapter, no runtime, no network. Not imported anywhere. |
| Cover-letter generation | **Missing** | Only the checker exists. |
| Inbox / calendar reconciliation | **Missing** | Gmail connector held by design. |
| Real portal adapters (Workday, Greenhouse, Lever) | **Missing, gated** | Needs terms-of-service decision per portal. |
| Outcome analytics (funnel by role family and résumé) | **Missing** | Stage snapshot only. |
| Gamification (XP, progression) | Partial | Quest art and deck exist; XP stays at owner-report policy, not tied to the quota. |

## 5. Ashura failure log mapped to requirements

The State column records the original baseline. See section 4 for the local review stack and the run log for regression evidence.

Ashura (the owner's operating agent) exposed these failures in real use. Each is a requirement.

| Failure | Requirement | State |
| --- | --- | --- |
| Wrong résumé uploaded | Chosen version logged with id, label, reason; compare before submit | Selection logged and "Mark ready" re-checks the saved résumé. Operations/Today "Ready" does not re-check it (needs schema change). |
| Wrong dates or facts | One canonical fact store with provenance; corrections kept | Logic built, no store or UI. **Missing.** |
| Upload failure | Retry, refresh, recovery with a saved checkpoint | **Missing** (belongs to adapters). |
| Unanswered required questions | Every field answered, n/a, blank-with-reason or awaiting a fact | Readiness gate built, not wired. |
| Forgotten instructions | Persistent, versioned operating policy | **Missing.** Policy lives in docs and agent notes only. |
| Wrong submission status | Receipt-verified counting | **Built.** |
| Messy spreadsheet | Relational records, import, export | **Built.** |
| Missed recruiter opportunities | Networking CRM and follow-ups | Manual CRM built. Verification and drafting missing. |
| Missed interview emails | Inbox reconciliation, calendar | **Missing.** |
| Low-quality cover letters | Evidence-grounded drafts, quality gate | Checker built, not wired, no generator. |
| Excessive supervision | Exception-based intervention (blocker stops one item, queue continues) | Blocker events and Today built; engine behavior proven on fake portal only. |
| Duplicate submissions | Dedupe by employer + requisition; never submit twice | Records built; engine guard on fake portal only. |

## 6. Work order

Sequence matters. Each item is its own small, independently reviewed change. Do not batch them into one large branch:
review depth is what has caught every data-integrity defect so far.

1. **Acceptance first.** Stand up an isolated local backend with fictional seed data and run the signed-in journey in
   `docs/acceptance-runbook.md` against it (handoff Phase 0). The owner separately runs the same journey against the
   hosted project. Record results. Nothing below is credibly "working" until the journey passes.
2. **Wire the built-but-unused core into Prepare**: readiness gate per application with owner-confirmed facts, claim
   checker on a pasted or drafted letter, résumé-mismatch check before "ready". Needs a facts table (migration: ask first).
3. **Atomic import.** Single database function so an import is all-or-nothing (migration: ask first).
4. **Reconcile Supabase migration history** before any `supabase db push` (ask first).
5. **Authorization records and an audit trail** (table + UI): create, expire and revoke a batch authorization; every
   action logs its policy id. No outbound action yet.
6. **Fake-ATS fixture** served locally, driven end to end in assisted mode, stopping before submit.
7. **Submission against the fake portal only**, with the engine, authorization, recovery after interruption and blockers.
8. **First real adapter** only for a portal whose terms allow automation, behind a feature flag, per-batch
   authorization, human submit by default.
9. **Inbox reconciliation** as an optional, read-only connector (ask first).
10. **Analytics** (funnel by role family and résumé version).

## 7. Acceptance tests that must exist and pass

Already covered: duplicate receipts count once; distinct requisitions stay distinct; uncertain match goes to review;
`applied` without evidence is pending, not failed; deadline in another timezone ranks above new leads; blocked item does
not stop the queue; side income excluded; malformed import rows reported per row; export round-trips through import.

Still required before the matching feature is called done:

- Résumé selection: right version for an IT-systems role vs a lab role; mismatch warning when the saved résumé changed.
- Planned certification never emitted as earned; corrected date retained over autofill.
- Cover letter: swap test (another employer's words break it), unsupported claim flagged, wrong employer flagged.
- Engine against the fake portal: no authorization, expired, revoked and over-limit all submit nothing; mid-batch revoke
  stops the rest; unclear result is never retried blindly; no double submit; prompt-injection text in a posting is inert;
  expired posting detected; interruption recovers from checkpoint.
- Every new route and action: owner check, same-origin check, RLS isolation test, fails closed on load error.

## 8. Definition of done

Same wording as the owner's release rule. A feature is done when it is implemented, tested, independently reviewed,
integrated, deployed where applicable, and verified against its acceptance criteria. Report four states separately:

| State | Meaning |
| --- | --- |
| Local pass | tests, lint, typecheck, `build` and `build:pages` clean |
| CI pass | the GitHub Actions run for the exact commit is green |
| Deploy pass | the workflow deployed that commit |
| Works in production | a smoke test of the live site passed |

Each change ends with a report: changes, validation, commit hashes, CI status, deploy status, blockers, next action.

## 9. Known gaps and risks

- **No signed-in acceptance pass has been completed** against the hosted project. Highest priority.
- **Import is two inserts, not a transaction.** A failure between them leaves a partial result.
- **Two hosted migrations were applied by hand** (dashboard) and are not in `supabase_migrations` history; earlier ones
  are also missing from it. Reconcile before `supabase db push`.
- **Operations/Today "Ready" does not re-check the saved résumé.**
- **Public demo is behind `main`** (last deploy from `f958670`).
- **Dev server origin:** local sign-in is pinned to `http://127.0.0.1:3102`; `next.config.ts` allows that dev origin
  (see `docs/ci-notes.md`).
- **Real portals** are the hard part: authentication, dynamic questions, uploads, verification codes and unexpected
  failures differ per employer. Expect adapters to be per-portal and fragile; do not promise arbitrary-site automation.

## 10. Decisions only the owner can make

1. Approve each hosted migration (facts table, atomic import, authorization/audit table), after a read-only check.
2. Reconcile the migration history on the hosted project.
3. Which portals, if any, may be automated after reading their terms; otherwise assisted fill with the owner submitting.
4. Runtime for the execution engine: local deterministic browser adapters (no model in the submit path) or an agent
   runtime. Recommended: deterministic adapters; models only draft and review.
5. When to redeploy the public demo.
6. Whether XP stays at owner-report policy or moves to confirmed-only.
7. Whether and when to connect read-only inbox and calendar access.

## 11. Instructions for any agent building from this file

- Design and identity: `docs/design-direction.md`. Résumé and letter quality: `docs/writing-standards.md`. Run plan,
  authorization rules, acceptance criteria and reporting: `docs/astra-handoff.md`; approvals record: `docs/astra-approvals.md`.
- Extend and consolidate; do not rebuild.
- One owner per set of files. Use a branch or worktree. Small PRs, each reviewed independently before merge.
- Run `tsc --noEmit`, lint, the full test suite and both builds before pushing. Run `rm -rf .next` before a typecheck
  if another branch was built in the same folder.
- Read job logs when CI fails; do not rerun blindly. Record recurring failures in `docs/ci-notes.md`.
- Commit author and message conventions are in the repository history; keep fixtures fictional.
