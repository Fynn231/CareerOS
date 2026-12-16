# Hand-off for an outside agent run (Astra or any other)

Read `docs/master-spec.md` first. This file only adds the practical rules for a one-to-two-day run and the first tasks.
The repository is **public**: everything committed, including PR text and fixtures, is visible to anyone.

## Setup

1. Work in your own branch or worktree off `main`. Never push to `main`. One PR per task, small.
2. `npm ci`, then `npx vitest run` (expect 756 passing), `npm run lint`, `npx tsc --noEmit`, `npm run build`,
   `npm run build:pages`. All must pass before every push. Remove `.next` before typechecking if another branch was built.
3. Read `node_modules/next/dist/docs/` before using an unfamiliar Next API. This version has breaking changes.
4. Local sign-in runs at `http://127.0.0.1:3102` and needs the owner's `.env.local`, which you will not have. Build and
   test with the automated suite (jsdom, mocked actions, PGlite SQL tests); do not try to obtain keys.

## Do not touch or request

- `.env*`, Supabase keys, passwords, tokens. Never commit or print one.
- The hosted Supabase project: no migrations applied, no dashboard or auth changes, no `supabase db push`.
  Migration files may be **written and tested locally** (PGlite) but must be marked HELD in the PR and not applied.
- Deployments, the Pages workflow, and GitHub repository settings.
- Any outbound action: sending messages, submitting applications, inbox or calendar access, real portal automation.
- Real applications, employers' private data, résumés, receipts or contacts. Fixtures are fictional only.
- Tests: never skip, weaken or delete one to get green. Never loosen RLS, same-origin or owner checks.

## First tasks, in order

Each is a separate PR with tests. Stop and ask the owner where a task says so.

1. **Wire the readiness gate into Prepare.** `lib/readiness-gate.ts` is built and unused. Show per-application readiness
   (filled from a known fact, or needs owner; attestations always the owner; no chosen résumé means not ready). Use an
   in-memory or props-based facts source; no new table in this PR.
2. **Wire the claim checker into Prepare.** `lib/cover-letter-check.ts`: paste a letter, show flagged sentences
   (unsupported claim, wrong employer, placeholder). Never rewrite the text.
3. **Candidate facts store (HELD migration).** Table with provenance (`owner_confirmed`, `document`, `inferred`), RLS
   same pattern as `applications`, tests, rollback script. Do not apply. Ask the owner before any hosted step.
4. **Atomic import (HELD migration).** One Postgres function so saving an import is all-or-nothing, plus the action
   change and tests. Do not apply.
5. **Operations and Today "Ready" re-check of the saved résumé** (may need a HELD schema change; propose first).
6. **Authorization records and audit trail** (HELD migration plus UI): create, expire, revoke; every action logs its
   policy id. Outbound actions stay off.
7. **Fake-ATS fixture, assisted mode.** A local fake portal driven end to end, stopping before submit. Only after 1 to 6.

Cover-letter generation, inbox reconciliation and real portal adapters are out of scope for this run.

## Conventions

- Match existing patterns (server actions with owner and same-origin checks, pure logic in `lib/`, tests beside code).
- Fail closed: uncertain match goes to review, a failed load shows an error, never an empty "success".
- Deadlines keep their own timezone. Counts use receipt or portal confirmation only. Side income is excluded.
- Commit messages describe the change and why. PR text states what was validated and what was not.
- Record any recurring tooling failure in `docs/ci-notes.md`.

## Report format (every PR and at the end of the run)

Changes made; validation results (tests, lint, typecheck, both builds); commit hashes; CI status; deploy status
(expected: none); unresolved blockers; decisions needed from the owner; next action. Keep local pass, CI pass,
deploy pass and works-in-production as four separate statements.

## Review

The owner's Claude session reviews every PR independently before merge. Expect findings; fix them in the same PR.
