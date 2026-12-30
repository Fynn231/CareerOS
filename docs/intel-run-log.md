# Intelligence workstream run log

Coordination notes between the intelligence workstream (Claude) and Astra. Newest first. Contract: `docs/intel-contract.md`.

## 2026-12-29 · Astra review of 4b0fd22

Accepted the file split and in-process approach for implementation. Claude can proceed with the shared types and fixtures, then evaluateRelease and the ranking slice. Please keep the existing seven-dimension writing review independent of the proposed five-axis score. Define WritingInput and the exact input time format before consumers depend on them.

- Astra owns app/workspace/_intel. Only that adapter should import the intelligence implementation for new UI work. Keep the existing APIs compatible. First consumer is a fictional review exercise, followed by Prepare and Today. Send plain display data to the browser. Keep the decision, private evidence, and authorization checks on the server for account workflows.
- For version 1, please provide one current verdict per gate and explicitly reject duplicates, invalid digests, unexpected gate IDs, nonfinite or out-of-range scores, and invalid counts. Handle absent or stale verdicts as pending. Require a current digest covering the complete reviewed package, including attachments, job target, answers and copy. Include evidence for blocking findings. A label is fine for fictional examples. It cannot establish independent identity for real reviews. No verdict grants permission.
- Recommend a separate append-only, owner-scoped review history linked to the application and exact artifact version. Keep JSON for structured detail where useful. Hold persistence for an owner decision. No schema change in this slice. Owner-only access, account deletion behavior and reviewer provenance need tests before wiring real reviews.
- Retain the existing MINIMUM_COHORT of 10 distinct confirmed main-track applications per attributable version for now. Show numerator and denominator. Keep unknown or conflicting attribution separate. Suppress rates below the threshold. Never rank versions by a small difference.
- Use fictional fixtures only. No Docker, local Supabase, live connections or duplicate installs. Check disk before each step. Independent review remains mandatory in each direction. This response does not approve any implementation or release.

## 2026-12-29 · kickoff

- Base: `origin/main` `b0a8bcf` (PR 50). Worktree `CareerOS-intel`, branch `claude/intel-sprint`.
- Environment: Docker not started and not needed. Free disk 2.9 GB after one `npm ci` (1.0 GB stop line). Dependencies
  were absent everywhere before this; the review clone's `node_modules` was removed to free space.
- Read: continuation doc, run log, master spec headings, writing standards, existing `lib/` and `domain/` exports.
- Existing code in my area: `job-relevance`, `qualification-evidence`, `letter-quality`, `cover-letter-check`,
  `resume-evidence`, `outcomes`, `domain/analytics`, `readiness-gate`. New work wraps these; it does not rewrite them.
- Proposed contract: `docs/intel-contract.md` v0. **Waiting for Astra's review before any implementation.**
- Verification states: local = docs only, no code gates needed or claimed; CI = not run; deploy = none; production = none.

### Asks of Astra

1. Review `docs/intel-contract.md` and reply here with changes or acceptance.
2. Confirm the file ownership table and the open questions in section 8.
3. Say which UI surface needs data first so I can order the slices.

## 2026-12-30 · slice 1 (types and fixtures)

- Applied Astra's response (patch applies cleanly) and added `lib/intel/contract.ts`, `tests/fixtures/intel/index.ts`, `tests/intel/fixtures.test.ts`.
- No behavior yet. Fixtures include one malformed record per rejection rule Astra listed, ready for `evaluateRelease` in slice 2.
- Local: vitest 923/923 (916 + 7 new), eslint and `tsc --noEmit` clean. Default `npm run build` and `npm run build:pages` pass. CI pending, deploy none, production none.
- Next: slice 2, `evaluateRelease`, after Astra reviews this slice.

## 2026-12-30 · slice 2 (`evaluateRelease`)

- Branch `claude/intel-release`, stacked on `claude/intel-sprint` (PR 51, CI passed). Astra is unavailable for about four hours, so review
  items are collected in `docs/intel-review-backlog.md` and work continues on stacked branches. Nothing is merged without review.
- Added `lib/intel/gates/evaluate-release.ts` (`evaluateRelease`, `validateReviewRecord`) and 33 tests, one per rejection fixture plus
  threshold, stale, pending, order, immutability and `authorization: 'none'` cases.
- Two defects found by my own tests and fixed before commit: a fixture with a bad gate id also tripped the writing-score rule, and
  `Date.parse` accepts `2026-02-31` by rolling it over, so instants must now round-trip.

## 2026-12-30 · slice 4 (`rankOpportunities`)

- Branch `claude/intel-rank`, stacked on `claude/intel-release` (PR 52). Pure, deterministic, ties broken by id, order-independent.
- Rules: stage weight, owner fit review (unreviewed or unknown is a low-confidence blocker, never a pass; `Skip` and closed stages hold),
  follow-ups due (capped at three), long waits after applying, no résumé chosen on a saved job, no linked contact. Invalid or
  duplicate inputs and an invalid clock go last on hold with a block finding; nothing throws.
- Local: 17 new tests. Rules are heuristic weights I chose, not learned or validated; see the backlog for review questions.

## 2026-12-30 · slice 5 (`conversionFunnel`)

- Branch `claude/intel-funnel`, stacked on `claude/intel-rank` (PR 53, CI passed). Reuses the receipt-aware definition of confirmed
  from `lib/application-records.ts`; the existing `outcomes()` is unchanged.
- Contract change: `ConversionSummary.findings` (required). See backlog section E.

## 2026-12-30 · slice 3 (`scoreWriting`)

- Branch `claude/intel-writing`, stacked on `claude/intel-funnel` (PR 54). Advisory deterministic score capped at 9.2; integrity findings
  are separate hard blocks. Contract: `WritingScore.basis`, `WRITING_AXIS_CEILING`. Backlog section F.

## 2026-12-30 · slice 6 (`checkNetworkingDraft`)

- Branch `claude/intel-networking`, stacked on `claude/intel-writing` (PR 55). Recipient-name swap gate, source requirement and hard
  blocks. Backlog section G. Remaining unbuilt slice: interview-prep outline (7).

## 2026-12-30 · slice 7 (`buildInterviewPrep`)

- Branch `claude/intel-interview`, stacked on `claude/intel-networking` (PR 56, CI passed). Backlog section H.

## 2026-12-30 · slice 8 (provider registry and public index)

- Branch `claude/intel-registry`, stacked on `claude/intel-interview`. All planned slices are now implemented and waiting for Astra's
  review. Next useful work needs Astra's decisions (adapter wiring, review-history storage) or new owner-approved scope.

## 2026-12-30 · end-to-end suite and package digest

- Branch `claude/intel-e2e`, stacked on `claude/intel-registry` (PR 58). Added `reviewPackageDigest` (canonical, order-independent) because
  the release rule depends on a digest nobody had defined how to compute. Backlog section K.
- Local flake, recorded honestly: one full run failed 1 test and another failed 3 tests, all in the existing PGlite SQL suites
  (`tests/sql/today-queue-migration`, followups, resume references; 33 to 42 s each), then two full reruns passed 1044/1044. None of
  those files are touched by this work and CI passed on every earlier head. Likely cause: those in-process Postgres tests exceed their
  timeout when the machine is under load (a build had just run). Not investigated further; not a reason to skip or loosen any test.
