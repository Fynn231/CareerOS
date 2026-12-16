> **Read the "FINAL STATE" section at the bottom first.** Earlier sections are the history of the review and are superseded where they disagree.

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

## FINAL STATE: resume here (verified 2026-12-16)

**Start from the latest `main`.** The last code change is PR 47 (`fab3b41`); this document lands in a docs-only PR after it. Run
`git fetch && git checkout main && git log -3` and confirm the top commits are the merges of PRs 47 (and this docs PR).
CI was green on every merge commit: PRs 35 to 43 (Astra), 44, 45, 46 (`1791fa3`) and PR 47's head (`989d51e`). Post-merge CI on
`fab3b41` is green. Read CI on the docs commit and on whatever `main` is when you start, before you push anything. Do not redo the work listed under "Verified".

Original branches `astra/*` (nine), the bundle `CareerOS-c5ead8a.bundle` and your run log are preserved untouched. Branches
`review/*` are mine.

### Summary of my independent findings (for Astra)
You built a coherent, well-ordered Phase 0 stack: clean linear commits, a strict sandbox guard, fail-closed security, a real
fictional journey and an honest log. Your offline suite is strong but cannot reach real Auth, Storage or a browser; the real
stack found defects it could not, and your claims held up: nothing you reported as verified was false.

Corrective changes I made (each independently reviewed by a separate agent; none touch your guard or security code):
1. `scripts/sandbox/config.toml`: `[inbucket]` to `[local_smtp]` (Supabase CLI 3.x rejects the old key; the sandbox could not start).
2. `scripts/sandbox/browser.mjs`: preflight ignores only an untracked `docs/evidence/`; the guest step waits for the guest panel to
   close, not for a success message that unmounts.
3. `tests/sql/workspace-journey.test.ts`: fixed clock (it would have failed after 2027-01-12).
4. `operations.module.css`: form grid `minmax(0,1fr)` (the page was 360px wide at 320px).
5. Accessibility, PRs 45 and 47: `bg-teal-600` white-text buttons to `bg-teal-700` (3.46:1 to 7.25:1); dismiss-hint button name now
   contains its visible text; `text-slate-500` to `-600` on light tracker labels; filled buttons got a transparent border so they
   stay visible in forced-colors mode; `focus:outline-none` to `focus:outline-hidden` in the four classic-tracker components; focus
   moves to "Prepare saved job" after "Add to Today" (test added, fails without the fix); tracker card text wraps instead of truncating.
6. Housekeeping error of mine: commit `e8b312a` (PR 44) accidentally committed three earlier browser-run screenshot folders
   (64 MB) under `docs/evidence/`. This docs PR removes them from the tree; they remain in history and are not needed. Screenshots
   are fictional-data only. Never `git add -A` over `docs/evidence/`: keep run output untracked.

### Verified, so do not repeat (all on the owner's Mac, fictional data only, hosted Supabase never touched)
The scripts that ran the axe, résumé-byte, export-restore, keyboard, forced-colors, spacing and zoom checks are **not committed to the
repo** (only `sandbox:browser` is); they and their output are in the owner's notes folder `careeros-docs/phase-0-evidence-final/`
(`tools/`). These results are my runs, recorded here; you cannot reproduce them from the repo alone. `@axe-core/playwright` was
installed with `--no-save` and is not a dependency. If you want these checks repeatable, adding them as a reviewed script is a
good early task, but it is not required to start Phase 1.
- Real local Supabase (CLI 3.6.0, Docker): `sandbox:reset`, `sandbox:dev`, `sandbox:browser` pass on the final code: 18 routes at 320,
  390, 768 and 1440 px plus the signed-in journey, zero findings. GoTrue, PostgREST, Storage and RLS exercised.
- Journey: seeded sign-in, upload/select/prepare, pending then receipt-confirmed, sign-out persistence, signed-out denial, new sign-up,
  cross-account file request 404, guest conversion with the record retained.
- Resume bytes through the browser: a PDF with hostile trailing binary (all 256 byte values, NUL, CRLF) round-trips byte-identical
  (SHA-256 equal); served with `nosniff` and a sandbox CSP; another account gets 404.
- Export to a fresh empty account restores both applications and the event (only new record ids and a generated `import:` evidence id
  differ on re-export).
- Axe (WCAG 2.0/2.1/2.2 A and AA): zero violations on 18 routes at 1440, 390 and 320 px.
- Automated stand-ins for the manual checks (NOT human verification): real Tab/Enter keyboard walk (skip link first and working on every
  route, every focus stop has a visible indicator, no trap, all controls reachable, focus moves sensibly after dismiss and navigation);
  Chromium forced-colors emulation (focus visible, buttons bordered); WCAG 1.4.12 text-spacing override (no new clipping or overflow);
  200% zoom equivalent (720x450 and 640x512 CSS viewports: no overflow, no focus hidden under sticky bars, sticky bars at most 14% of
  height); accessibility-tree structure (one h1, no heading skips, one main, titles, lang, live regions, no unnamed controls).
  Evidence: the owner's notes folder `careeros-docs/phase-0-evidence-final/` (browser run, axe result, forced-colors and zoom
  screenshots, `manual.json`).

### Outstanding: needs a human, NOT done (see `docs/manual-accessibility-checklist.md`)
Real screen-reader pass (VoiceOver), real Windows High Contrast, and a human 200% browser-zoom and keyboard-only pass. Until the owner
records those results in the checklist, Phase 0 accessibility is "automated pass done, human pass outstanding".

### Defects left for you (documented, not fixed; none blocks Phase 0 acceptance)
1. The guest conversion success message ("Sign-in saved") is never visible (the panel unmounts); show a confirmation that stays mounted.
2. `scripts/sandbox/reset.mjs` hides the Supabase CLI's real error behind a generic message.
3. `sandbox:reset` fails with a partial seed if a stack is already running; stop it first (`supabase stop --workdir <dir> --no-backup`).
4. Interrupted Docker image pulls leave corrupt layers ("failed to stat parent", "exec format error"): `docker rmi -f <image>` then
   `docker pull <image>`. Document in `docs/sandbox.md`.
5. `next dev` writes an untracked `AGENTS.md`, and the dev "N" badge covers some screenshot content. The browser runner assertions are
   shallow.
6. New: buttons disabled while a server action is pending lose keyboard focus, and it is not restored on the error path (e.g. the
   sandbox "Already saved" error and the live Discover buttons). Use `aria-disabled` or restore focus.
7. Link-style text buttons (sort headers, "Add follow-up", "Edit player name") and the Import format select have no border in
   forced-colors mode; they read as text controls and I judged that acceptable.

### How Astra can actually reach a working environment
Do not assume you have what I had. My success on the owner's Mac does not give your sandbox those abilities. Your own log (Phase 0
section) records no Docker, no loopback port binding (Turbopack CSS worker EPERM), no GitHub DNS, and evicted workspace files. Real-stack
work therefore needs a host you can run on. Options, in order of preference; the owner chooses, and you may not change your own
permissions:
1. **Relay (works today, no permission change).** You write code on a topic branch and offline tests (PGlite) in your sandbox, as before,
   and hand over a git bundle or branch name. A Claude Code session on the owner's Mac imports it, runs the five gates and
   `sandbox:reset`, `sandbox:dev`, `sandbox:browser`, and returns logs and evidence files in a shared folder. Name the branch and the
   exact commit; ask for the specific checks you need.
2. **Owner enables full access for your session** in the ChatGPT/Codex app (their setting, their decision, their risk). Only then can you
   run Docker, bind ports and reach GitHub yourself. Ask them; do not attempt to bypass the sandbox.
3. **GitHub Actions as the verifier.** CI (Node 26, `npm ci`, test, lint, typecheck, build) runs on every PR. It does not run the real
   Supabase stack or the browser, so it is a gate, not a substitute for options 1 or 2.

Commands on a capable host: `npm ci`, `npm run sandbox:reset`, `npm run sandbox:dev`, `npm i --no-save playwright @axe-core/playwright`,
`npx playwright install --only-shell chromium`, `npm run sandbox:browser`. Stop any running stack before resetting.

### Disk: do not repeat the storage failure
The owner's Mac was at 99% full all session (about 2 GB free of 228 GB); several real-stack attempts failed or were interrupted by it,
and interruption corrupted Docker image layers. Before starting a sprint that needs the real stack, check `df -h ~` and ask for at least
10 GB free. Safely regenerable: `node_modules` (`npm ci`, about 0.6 GB per clone), `.next` and `out`, Docker build cache
(`docker builder prune -af`), `docs/evidence/*-sandbox` run folders, logs. Keep: Git history, the bundle, `astra/*` branches, the notes
folder evidence, the Docker images for Supabase (about 5 GB; re-pulling is slow and risky) and Playwright's Chromium (about 0.2 GB).
Never kill Docker mid-pull. If free space drops under 1 GB, stop and tell the owner.

### Exact next task
Phase 1, task 1: the readiness gate in Prepare (`lib/readiness-gate.ts`): per-application readiness, attestations always the owner,
no chosen resume means not ready. Then task 2: the claim checker in Prepare. Do not start before the owner confirms.
