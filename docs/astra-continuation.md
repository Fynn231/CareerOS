# Continuation brief for Astra (Phase 0 verified state)

Written 2026-12-16 by the independent reviewer (Claude). Read after `docs/astra-handoff.md` and `docs/astra-run-log.md`.
Goal of this file: you resume implementing, not rediscovering your own work or the environment.

## 1. Verified repository state

- GitHub `main` is `6c465e9` (PR 34). Your bundle's `main` is identical, so nothing needed reconciling.
- Your nine branches are a clean linear stack, one commit each, each based on the previous one. They are pushed unchanged
  as `astra/*` (same commit ids you reported) and opened as stacked PRs 35 to 43. PR 44 holds the reviewer's two fixes.

| PR | Branch (commit) | Base |
| --- | --- | --- |
| 35 | astra/backend (4e900c5) | main |
| 36 | astra/guard (15913e3) | astra/backend |
| 37 | astra/blocker-restore (5164e5d) | astra/guard |
| 38 | astra/journey (e131be8) | astra/blocker-restore |
| 39 | astra/fictional-profile (5a63762) **owner decision** | astra/journey |
| 40 | astra/browser (5a11464) | astra/fictional-profile |
| 41 | astra/guest (b76cb05) | astra/browser |
| 42 | astra/files (d4f8680) | astra/guest |
| 43 | astra/phase-0-checkpoint (c5ead8a) | astra/files |
| 44 | review/phase-0-fixes (see git log) | astra/phase-0-checkpoint |

**Resume from `review/phase-0-fixes`** (it contains everything above). Once PRs are merged, rebase future work onto the new
`main`. Do not rewrite the pushed `astra/*` branches; make fixes on new branches.

## 2. What is independently confirmed (on a Mac with Docker, loopback HTTP and GitHub access)

- All five gates pass on the checkpoint tip: 786 tests in 116 files, lint, `tsc --noEmit`, default `npm run build`
  (Turbopack) and `npm run build:pages`. Your Webpack fallback was only an environment workaround; the default builds work
  where ports can be bound.
- The guard, guest actions and reset script were read in full: fail-closed on unknown sandbox flags, exact-origin matching,
  redirects refused, live boards disabled in sandbox, reset runs from a private temp directory so a linked hosted project
  cannot be touched.

## 3. Still NOT confirmed (Phase 0 is not complete)

*Updated after the real-stack run; see "Real-stack findings" at the end of this document.* The real local stack and
`sandbox:browser` now pass (no findings, 18 routes x 4 widths, at commit c75a99f; this file's later commits are docs only).
Still unverified: contrast, zoom, touch targets, keyboard and screen-reader checks (need a human or axe pass); the browser
run's assertions are shallow; résumé byte-integrity and import/export restore are covered only by the offline suite.

To repeat the run on a host with Docker, the Supabase CLI and about 5 GB free: `npm ci`, `npm run sandbox:reset`,
`npm run sandbox:dev`, `npm i --no-save playwright`, `npx playwright install --only-shell chromium`, then
`npm run sandbox:browser`. Stop any running stack before resetting.

## 4. Environment

- Reviewer's Mac: Node 24.22, npm 11, Docker Desktop 29, Supabase CLI 3.6.0 (tested), Playwright and the Chromium headless
  shell installed for the run, GitHub authenticated, loopback HTTP works. Free disk was the limiting factor and is why the
  run took several attempts.
- Your own sandbox cannot bind ports, reach Docker or resolve GitHub. Fixing the owner's Mac does not change that. Do the
  real-stack run on a machine that has the capabilities above, or have the owner/reviewer run it and read the evidence.

## 5. Defects found in review (none are security blockers)

Corrected in PR 44 (reviewer's change, needs its own review):
1. `scripts/sandbox/browser.mjs`: the clean-tree preflight failed on the untracked `docs/evidence/` folder that a run creates,
   so every rerun stopped. Now ignores only that path.
2. `tests/sql/workspace-journey.test.ts`: `rankToday` used the live clock against a fixed 2027-01-12 invite, so the test would
   fail once that date passed. Fixed clock.

3. `scripts/sandbox/config.toml`: **found by the first real-stack run.** Supabase CLI 3.x rejects `[inbucket]` ("no longer
   supported. Use local_smtp instead"), so `npm run sandbox:reset` could not start. Changed to `[local_smtp]`; the CLI then
   accepted the config and began pulling images. Nothing in the offline suite exercises this file, which is why it was missed.
   Pin the CLI version you test against in `docs/sandbox.md` (tested: 3.6.0).

Left for you to evaluate (documented, not changed):
4. **Public copy change** (PR 39): `PlayerRail` shows "River" and labels the credentials as fictional on the public demo.
   The owner approved this change in chat on 2026-12-16; it still needs exact-commit CI and merge in stack order.
5. **Test fidelity:** the SQL action client returns dates as JS `Date` serialization, not PostgREST strings
   (`2027-01-12T22:00:00+00:00`, `"2026-12-24"`); the storage double returns `error: null` on misses, ignores `upsert` and
   `limit`, and does not enforce bucket limits or mime types; session identity and the DB role claim are set separately
   (`auth.uid()` reads only the legacy claim setting), so "signed out" assertions come from the mocked user, not the anon role.
   Align the doubles with the real services or assert on behavior, then confirm on the real stack.
6. **CSV restore:** a stale, edited or resolved-then-exported blocker row now goes to review and aborts the whole import, so
   restoring an older backup needs hand-editing. Decide whether that is acceptable. Missing tests: reopened-after-resolve,
   duplicate open blockers, a leading `=`/`-` in the issue, and restoring into an empty workspace through the database.
7. **Browser runner:** per-route assertions are shallow (200, pathname, no-store, overflow, focus), so an error page that
   returns 200 passes; signed-out denial covers one file URL and `/workspace` only; the "second account" is a fresh signup, not
   the seeded second owner; DOCX identity is untested; step failures print only the step name.
8. **Evidence location:** screenshots go to `docs/evidence/` and are not gitignored. Review before committing; never commit
   anything with real data.
9. **Guard scope:** it applies only when the sandbox flag is set. A plain `npm run dev` with hosted keys in `.env.local` is
   unprotected, as before.
10. Claims to tighten: "Whole export now restores unchanged" holds for the same workspace only; the evidence table is offline
   observation, not browser acceptance.
11. Weak assertions in `sandbox.test.ts` (`>= 10` migrations; the anonymous storage `42501` reflects the simulator's missing
    grant) and the forged `stage` is never read back directly.

## 6. Restrictions that still apply

Everything in `docs/astra-handoff.md`, `docs/astra-approvals.md` and `docs/master-spec.md`: no hosted Supabase, no deploy, no
real mail or application data, no outbound action, no spending, no self-authorization.

## 7. Exact next steps

1. The real-stack run has passed (see the end of this document). Record it in the run log with commit c75a99f, finish the
   accessibility pass, then mark Phase 0.3 and 0.4 complete once PRs 35 to 44 are merged in order.
2. **Next Phase 1 task: task 1, the readiness gate in Prepare** (`lib/readiness-gate.ts`): per-application readiness, with
   attestations always the owner and no chosen résumé meaning not ready. Then task 2, the claim checker in Prepare.


## Real-stack findings (2026-12-16, review run on the owner's Mac)

Real local Supabase (CLI 3.6.0, Docker Desktop), fictional accounts only, hosted Supabase never touched.

**Passed on the real stack (`npm run sandbox:reset`, `sandbox:dev`, `sandbox:browser`, Chromium 160):**
- Stack start and seeding of two fictional owners; GoTrue and PostgREST healthy.
- Seeded sign-in, saved listing, résumé upload and selection, prepare, pending report, receipt confirmation.
- Sign-out persistence, signed-out denial (`/workspace` redirects), new sign-up, cross-account file request returns 404.
- Guest start, add a job, attach an email, save a password, sign out, sign back in: the record was still there
  (1 record before, 1 after).
- 18 routes at 320, 390, 768 and 1440 px: 72 route screenshots plus 8 journey screenshots, no horizontal overflow
  after the fix below (run at c75a99f). Evidence is on the reviewer's Mac in the untracked, uncommitted `docs/evidence/` folder (22 MB;
  see item 8 above).

**Defects found by the real run and fixed on `review/phase-0-fixes`:**
1. `[inbucket]` rejected by CLI 3.x (use `[local_smtp]`).
2. Browser runner waited for a success message that unmounts with the guest panel; it now waits for the panel to close,
   and persistence is proven by the sign-in and restored-record checks.
3. `/workspace/operations` was 360 px wide at a 320 px viewport (the record-event form grid sized to its longest option);
   the history page was also reported by the runner. Fixed with `minmax(0, 1fr)` and shrinkable labels and selects.

**Findings left for Astra (not changed):**
- The guest conversion success message ("Sign-in saved...") is never visible to the user because the panel unmounts.
  Show a confirmation somewhere that stays mounted.
- `reset.mjs` hides the CLI's real error behind a generic message. Print the CLI stderr.
- `sandbox:reset` fails if a stack is already running (partial seed); stop it first or make reset do that.
- Interrupted image pulls leave corrupt Docker layers ("failed to stat parent", "exec format error"); fix with
  `docker rmi -f <image>` then `docker pull <image>`. Document it in `docs/sandbox.md`.
- `next dev` writes an untracked `AGENTS.md` that dirties the browser preflight.
- The Next.js dev "N" badge overlaps content in screenshots; disable the dev indicator for sandbox evidence runs.
- Runner assertions are still shallow. Contrast, zoom, touch targets and screen-reader checks are NOT done and need a
  human or axe pass. Resumé byte-integrity and import/export restore are covered only by the offline suite, not the
  browser run.

**Is Phase 0 genuinely complete?** Mostly. Real Auth, PostgREST, Storage and the signed-in journey now pass locally, and
the layout run is clean. It is not complete until the accessibility pass above is done and PRs 35 to 44 are reviewed
and merged in order. Nothing was deployed and nothing was verified in production.

---

## FINAL STATE: resume here (written after the whole stack merged)

Latest verified `main` when this was written: **d933ac6** (merge of PR 45). Merge commits: PRs 35 to 43 (Astra, one original commit each, final
tree identical to checkpoint c5ead8a), PR 44 (review fixes), PR 45 (accessibility). CI was green on every merge commit through 54f68e4.
The docs-only PR carrying this section lands after d933ac6. Final-tree evidence: browser run `2026-12-16T12-11-26-347Z-sandbox`
(81 files, zero findings) and axe zero violations, saved in the owner's notes folder `careeros-docs/phase-0-evidence-final/`.

**Resume from latest verified `main`.** Do not redo Phase 0 work listed as validated below. Original branches
`astra/*` (nine), the bundle `CareerOS-c5ead8a.bundle` and your run log are preserved untouched. Review branches
`review/phase-0-fixes` (merged as PR 44) and `review/a11y-contrast` (PR 45) are mine.

### Summary of my independent findings (for Astra)
You built a coherent, well-ordered Phase 0 stack: clean linear commits, a strict sandbox guard, fail-closed security, a real
fictional journey and an honest log. Your offline suite is strong but could not reach real Auth, Storage or a browser, and the
real stack found five defects it could not. Your claims held up: nothing you reported as verified was false.

Corrective changes I made (each independently reviewed by a separate agent; none touch your guard or security code):
1. `scripts/sandbox/config.toml`: `[inbucket]` -> `[local_smtp]` (Supabase CLI 3.x rejects the old key; sandbox could not start).
2. `scripts/sandbox/browser.mjs`: preflight ignores only an untracked `docs/evidence/`; guest step waits for the guest panel
   to close, not a success message that unmounts.
3. `tests/sql/workspace-journey.test.ts`: fixed clock (the test would have failed after 2027-01-12).
4. `app/workspace/operations/operations.module.css`: form grid `minmax(0,1fr)` (page was 360px wide at 320px).
5. Accessibility (PR 45): `bg-teal-600` white-text buttons -> `bg-teal-700` (3.46:1 -> 7.25:1), dismiss-hint button name now
   contains its visible text, `text-slate-500` -> `text-slate-600` on light tracker labels. Axe: zero violations.

### Verified, so do not repeat
- Real local Supabase (CLI 3.6.0, Docker): `sandbox:reset`, `sandbox:dev`, `sandbox:browser` pass; GoTrue, PostgREST, Storage, RLS.
- Journey: seeded sign-in, upload/select/prepare, pending then receipt-confirmed, sign-out persistence, signed-out denial, new sign-up,
  cross-account file request 404, guest conversion with the record retained.
- Résumé byte integrity through the real browser: a PDF with hostile trailing binary (all 256 byte values, NUL, CRLF) round-trips
  byte-identical (SHA-256 equal); served attachment and inline with `nosniff` and a sandbox CSP; seeded file matches its stored hash.
- Import/export restore: export from one account imported into a fresh empty account restored both applications and the event;
  differences on re-export are only new record ids and a generated `import:` evidence id.
- Axe (WCAG 2.0/2.1/2.2 A and AA): zero violations on 18 routes at 1440, 390 and 320 px after PR 45.

### Outstanding (not done; be honest about these)
- Screen-reader testing (VoiceOver/NVDA), forced-colors/high-contrast mode, text-spacing override and 200% browser zoom by a human.
  Axe does not prove those. Phase 0 stays "automated accessibility pass done, manual pass outstanding".
- The guest conversion success message is never visible (the panel unmounts). Show a confirmation that stays mounted.
- `reset.mjs` hides the CLI's real error; `sandbox:reset` fails if a stack is already running; document
  `docker rmi -f` + `docker pull` for corrupt layers; `next dev` writes an untracked `AGENTS.md`; the dev "N" badge covers
  screenshot content. Browser runner assertions are still shallow.
- Nothing is deployed. Hosted Supabase was never touched and held migrations are unapplied.

### Exact next task
Phase 1, task 1: the readiness gate in Prepare (`lib/readiness-gate.ts`): per-application readiness, attestations always the owner,
no chosen résumé means not ready. Then task 2: the claim checker in Prepare. Do not start before the owner confirms.
