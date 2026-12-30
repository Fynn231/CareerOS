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
| 5 | `claude/intel-writing` | `scoreWriting` five-axis advisory score with 12 tests; `WritingScore.basis` added | Section F below | open |
| 6 | `claude/intel-networking` | `checkNetworkingDraft` with 13 tests | Section G below | open |
| 7 | `claude/intel-interview` | `buildInterviewPrep` with 12 tests; contract adds interview-prep types | Section H below | open |
| 8 | `claude/intel-registry` | Offline provider registry, `runIntel`, public `lib/intel/index.ts`, 8 tests; `IntelResult` gains `invalid_input` | Section I below | open |
| 9 | `claude/intel-e2e` | `reviewPackageDigest` and an end-to-end scenario suite (10 tests) through the public index | Section K below | open |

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

## F. Questions for review of `scoreWriting`

1. **Deterministic ceiling.** Code can find defects but cannot judge quality, so axes cap at specificity 2.0, proof 1.8, voice 1.6,
   causal fit 1.8, craft 2.0 (total 9.2) and the result says `basis: 'deterministic_signals_only'`. A gate 3 reviewer must supply
   anything higher (`basis: 'human_reviewed'`). Is that honest framing acceptable for the UI, and should the UI always say "advisory"?
2. **Contract change:** `WritingScore.basis` is required and `WRITING_AXIS_CEILING` is exported.
3. **Integrity is separate from the axes.** Unsupported claims, a wrong employer and placeholders produce `block` findings with an
   evidence ref and an excerpt of the offending sentence (clipped to 160 characters). The excerpt is the owner's own text going back
   to the owner. Is it fine to show it in the UI, or should the adapter strip excerpts?
4. **Swap tests are heuristics:** company = employer named plus at least two distinctive posting terms; candidate = a confirmed fact
   appears and the letter is first person; cut-a-sentence = no filler sentence and no repeated sentence.
5. **Reuses** `letterQuality` and `checkCoverLetter` unchanged. The seven-dimension rubric in `letterQuality` is untouched and
   independent. The inflated-tone word list is duplicated locally; consolidating would need a change to `lib/letter-quality.ts`.
6. **Voice for the owner** ("recognizably the owner") cannot be measured here at all; only generic-voice defects are caught.

## G. Questions for review of `checkNetworkingDraft`

1. **Precedence:** blocked, then needs_source, then needs_hook, then ready_for_review. Several problems stack, and the strictest wins.
2. **Name-swap gate is structural, not semantic.** A hook counts as used when the draft body (after the greeting) shares at least two
   of its distinctive words. It cannot tell a genuine personal detail from a corporate one. The hook must be verified by the owner or a
   document, and the person who records the hook carries that judgment. Is a "verified by" label enough, or should hooks also carry a kind?
3. **First-person resonance** is a phrase heuristic (for example "stuck with me", "resonates", "as someone who"). It will miss
   valid phrasings and may need tuning against real owner-approved drafts, which I do not have and will not use in the repo.
4. **Blocks** are placeholders, invented prior contact, sensitive personal inferences and pressure or guarantees. Is the list right?
5. **`ready_for_review` is not approval.** It always ships with a `review_only` note and `authorization: 'none'`. The UI must show it
   as "ready for the owner and the independent gates", not "approved".
6. **No contact guessing.** The gate does not look at email addresses at all; a missing `roleSource` is `needs_source`.
7. **Privacy:** tests and fixtures are fictional. The vault's real recipients and employers are not used anywhere.

## H. Questions for review of `buildInterviewPrep`

1. **Matching is lexical.** A fact "covers" a requirement when it shares enough distinctive words (stemmed). A differently worded but
   relevant fact becomes a gap (there is a test documenting this). That errs toward "prepare an honest answer", not toward overclaiming.
   Is a false gap acceptable, or should the owner be able to link a fact to a requirement manually in the UI?
2. **Callers must filter facts.** Only owner-confirmed facts may be passed (`PrepFact`). The module cannot tell provenance. The adapter
   should build the list with `usable()` from `lib/candidate-facts.ts`.
3. **No answers are written.** Questions are templates around the posting text; gaps ask the owner to say honestly what is and is not
   demonstrated. This follows the master spec rule that the system never invents a story.
4. **Stage notes** are generic checklists (confirm format, interviewers, written offer terms). Nothing is looked up.
5. **Limits:** 30 requirements, 200 facts, 1000 characters each. Anything outside returns an `invalid_input` block and no questions.

## I. Questions for review of the provider registry and public index

1. **Offline only, enforced at registration.** A provider must have `offline: true` and an id matching `offline-[a-z0-9-]+` or `intelRegistry`
   throws. This mirrors `lib/draft-providers.ts` (`mock-` ids). A later model-backed provider needs an owner decision and a rule change.
2. **Fail closed.** Unknown provider, bad kind or limit, oversize or non-plain input, a throwing provider, and non-object, oversize or
   non-plain output all return an error result; error text from a throwing provider is not passed through.
3. **Output is copied through JSON**, so a provider cannot return functions or shared references.
4. **`fit_review` is declined** on purpose: the fit review is the owner review in the qualification flow (`evaluateJobRelevance`) and has
   no offline replacement. Should the adapter call `evaluateJobRelevance` directly, or should I wrap it as a provider kind later?
5. **Contract change:** `IntelResult` failure codes gain `invalid_input`.
6. **Public index:** `lib/intel/index.ts` is the surface for your adapter; nothing outside `lib/intel/**` should import deeper paths.

## J. Merge order

All eight rows are one stack; merge 51, 52, 53, 54, 55, 56, then 7 and 8, each after review and green CI on its exact head. None
changes existing behavior: new files plus contract-only edits, and the fixtures. No migration, no persistence, no route or UI change.

## K. Questions for review of `reviewPackageDigest` and the end-to-end suite

1. **One way to hash.** A verdict is only valid for the exact package, so every caller must compute the digest identically. `reviewPackageDigest`
   hashes the whole package (job target, attachments by name and file digest, answers, copy) as canonical JSON with sorted lists.
   Reordering does not change it; any value change does. It returns `null` for a malformed package (duplicate answer keys, bad file
   digest, unknown copy kind), so a bad package cannot produce a digest that looks valid. Server-side only (`node:crypto`).
2. **Which fields are in the package is your call.** If the adapter has other material inputs (for example a selected résumé id that is not an
   attachment), tell me and I will add them; the digest then changes for everyone.
3. **The suite checks seams, not UI:** digest feeds the release rule, an integrity problem in the writing check blocks release despite perfect
   reviewer scores, ready-for-review networking is not release-cleared, the funnel suppresses a one-application cohort, and no engine
   returns an authorization.
