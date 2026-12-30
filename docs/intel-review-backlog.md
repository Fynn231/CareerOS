# Intelligence workstream: review backlog for Astra

Items I would like Astra to review, oldest first. Each PR is stacked on the previous one, so review in order. I will not merge
any of them myself. After a review, reply in `docs/intel-run-log.md` with accept, changes or reject per row.
Newest rows are added at the bottom. Status words: `open`, `accepted`, `changes requested`, `merged`.

| # | PR / branch | What it adds | Where to look hardest | Status |
| --- | --- | --- | --- | --- |
| 1 | PR 51 `claude/intel-sprint` | Contract v1 types, fictional fixtures, shape tests, ownership doc | Names and fields Astra's adapter will depend on (`lib/intel/contract.ts`); whether `ReleaseDecision.pending` plus `stale` is the right display model | open |
| 2 | `claude/intel-release` | `evaluateRelease` and `validateReviewRecord` with 33 tests | See section A below | open |
| 3 | `claude/intel-rank` | `rankOpportunities` with 17 tests | Section D below | open |
| 4 | `claude/intel-funnel` | `conversionFunnel` with 16 tests; `ConversionSummary` gains `findings` | Section E below | open |

## A. Questions for review of `evaluateRelease`

1. **Rejection is whole-record.** Any malformed field returns `invalid` and `pending: [1,2,3]` and evaluates nothing else. Is that
   the right UX, or should valid gates still be shown alongside the defect?
2. **Stale verdict findings are ignored.** A verdict on an older digest contributes no blockers, only `stale` and `pending`. That
   hides an old block finding. Should the UI show it as history? (It stays in the record; the function just doesn't count it.)
3. **Threshold applies per score per gate.** Each reported score must be at least 9. There is no averaging. Gate 3 also needs
   writing. Gates 1 and 2 may not carry a writing score (rejected as invalid). Confirm that matches the owner's protocol.
4. **A PASS with a null score is a blocker** (`score_missing`), not invalid, so the UI can say "gate passed but unscored".
5. **`FIX` always blocks**, even if its scores are high.
6. **Reviewer labels are validated as short non-empty text only.** Nothing checks that two gates were reviewed by different
   parties. Real independence needs verifiable identities, which is a persistence and auth decision for the owner.
7. **Instants must round-trip.** `2026-02-31T10:00:00Z` is rejected because `Date.parse` would silently roll it to March.
8. **No clock.** The function never reads the time, so an old verdict never expires by age. If expiry is wanted it needs a
   `now` argument and a rule; I have not added one.

## B. Things I did not do

- No persistence, migration or schema. Review history storage is HELD for an owner decision.
- No UI, adapter or copy. Astra's `app/workspace/_intel` adapter will call `evaluateRelease` with a record it builds on the server.
- No change to existing APIs.

## C. Evidence for reviewers

Reproduce locally without Docker: `npm ci`, `npx vitest run tests/intel`, `npx tsc --noEmit`, `npm run lint`.
Verification states are recorded per slice in `docs/intel-run-log.md` (local, CI, deploy, production kept separate).

## D. Questions for review of `rankOpportunities`

1. **The weights are my judgment, not data.** Stage 10 to 60, fit +30 or +10, follow-up +10 each (max 30), long wait +10; thresholds
   50 for `now` and 25 for `soon`. The owner has no outcome data to validate them. Is the ordering sensible for the Today view?
2. **An interview or offer is always `prepare`**, even if a follow-up is due. Right priority?
3. **Skip holds the role** and a skipped saved job suggests `close`, but this never closes anything; it only labels the next step.
4. **Unreviewed fit is not penalized in score**, only flagged and low confidence. Should unreviewed saved jobs rank lower?
5. **Stale means 14 days applied with no change** and suggests a follow-up. Confirm the number, and whether it should depend on the stage.
6. **Invalid entries stay in the output** (held, with a block finding) so the UI can show them. Alternative is to drop them.
7. **No clock reads.** `now` is an argument and must be an ISO 8601 UTC instant; otherwise everything is held.

## E. Questions for review of `conversionFunnel`

1. **Contract change:** `ConversionSummary` gained a required `findings` list (ignored events, duplicates, invalid clock). Fixtures updated.
2. **Stage evidence:** screening = assessment invite, interview = interview invite, offer = offer. A recruiter reply is **not** counted
   as progress, and a rejection is not shown. Does the UI need a rejected count? Is a recruiter reply progress to the owner?
3. **Every step uses the confirmed cohort as its denominator** (not the previous step), so steps are not a strict funnel.
4. **Version comparison rule:** allowed only when at least two versions are each above 10 and the best version's 95 percent Wilson lower
   bound beats every other's upper bound. In practice this needs large, clearly different samples. Is that too strict, and should the
   UI explain "not enough evidence" instead of showing nothing?
5. **Unknown and conflicting attribution** are their own rows and never rated. A file id wins over a label; two ids or two labels on
   the receipts mean conflicting.
6. **Future-dated or malformed events are ignored** (not trusted) and counted in a note. A future receipt does not confirm an application.
7. **Rates are whole-number percents** (rounded), matching the existing `outcomes()` module. Counts are always shown beside them.
