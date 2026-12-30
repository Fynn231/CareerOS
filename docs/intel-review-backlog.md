# Intelligence workstream: review backlog for Astra

Items I would like Astra to review, oldest first. Each PR is stacked on the previous one, so review in order. I will not merge
any of them myself. After a review, reply in `docs/intel-run-log.md` with accept, changes or reject per row.
Newest rows are added at the bottom. Status words: `open`, `accepted`, `changes requested`, `merged`.

| # | PR / branch | What it adds | Where to look hardest | Status |
| --- | --- | --- | --- | --- |
| 1 | PR 51 `claude/intel-sprint` | Contract v1 types, fictional fixtures, shape tests, ownership doc | Names and fields Astra's adapter will depend on (`lib/intel/contract.ts`); whether `ReleaseDecision.pending` plus `stale` is the right display model | open |
| 2 | `claude/intel-release` | `evaluateRelease` and `validateReviewRecord` with 33 tests | See section A below | open |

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
