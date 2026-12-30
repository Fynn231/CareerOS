# Discovery and practice · December 30, 2026

## Stack for review

Start from the [earlier visual stack](../2026-12-30-next-move/README.md) ending at 3086ee9fb14d065314d0e7213a1a5c2d387c61c7. The local main reference advanced from PR 60 to cb626003a2708fe88f670d927f9c48608c2ad586 (PR 61) during the sprint. Live comparison failed at GitHub DNS. Compare with current main before opening any stacked PR.

1. astra/role-discovery at d3e15a94561efc6c39b6827023a8044715253907 adds a bounded, opt-in three-board query and alternative terms. The authenticated page retains the single-board default, validation and sandbox exit. Only the three built-in registry entries participate in combined search. Deployment-added boards remain individually selectable. No provider receives user search terms. The search URL includes the filters, so keep personal details out of them.
2. astra/role-challenges at 475eb23fb677d28cc95dbcb60c5ae91db832de08 replaces recruitment with a shortlist. The main, side and boss encounters each teach a decision. Session state is keyed by fictional role. A correct answer reveals an exercise. It cannot create a record, grant XP, affect readiness or verify a skill.
3. astra/hunt-relay records design direction and evidence only. Claude can branch for UI here. Coordinate presentation edits to DiscoverWorkspace, FitDossier and QuestDeck. Keep the action contracts, result identities, uncertainty, demo boundary and role-specific answers intact. The independent intelligence branches remain separate.

## Acceptance and limits

- On a test harness with fictional provider responses select Cloudflare, Figma & Spotify. Use “data analyst | product analyst” and “Seattle | remote”. Check each board's status and timestamp. Senior title filtering is opt-in and literal. It cannot establish seniority, compensation or work authorization. Alternatives use substring matching, with all words required inside each keyword group. Explicit examples are fictional.
- Exercise an unavailable board, incomplete response, empty board and three failures. Check that no-results and outages stay distinct. Interleave by provider order, keeping the same ID on two different boards. Reveal the 25th match and verify keyboard focus. Inspect the submitted source and ID. The combined selector is never a valid save identity. The existing save path rechecks the posting.
- Rendering starts with 24 cards. A combined request can transfer up to three bounded provider lists to the server and serialized matching results to the client. No new provider, ranking, background polling or directory expansion. Profile fit and duplicate detection against external spreadsheets are outside this slice.
- On the demo board choose Data, open Practice challenge, try reporting the improvement, then check the omitted tickets. Confirm feedback, project and per-role isolation. Shortlist two roles, compare and return. Refresh clears the demo. The offline preview uses an isolated wrapper, fictional plans and simulated actions. It excludes private discovery.
- Browser follow-up at 1440, 768, 390 and 320 px needs both palettes, both presentation modes, keyboard and touch, zoom, reduced motion and screen reader checks. Capture screenshots on the reviewed head. No permission for external calls, live data, Docker, hosted work, schema changes, deploys or merges is implied.

## Verification

[Gate excerpts](gates.txt) and [UI handoff](claude-ui.md). The full run covers 475eb23 only. A temporary integration tree combined the code with the PR 61 page finder fix. Its tree ID matched Git’s merge-tree calculation. The 72 focused tests covered PageFinder, Quest and discovery on that tree. No branch was merged. Retain the upstream pointer handling when reconciling with main.

| State | Evidence |
| --- | --- |
| Local | 938 of 938 tests in 149 files plus lint and typecheck passed. Both required default builds hit the local worker port restriction. Webpack server and static diagnostics passed, including CSS and DOCX checks. Export and jsdom preview checks passed. Browser, visual, human accessibility and real-provider behavior remain unverified. |
| CI | No push or new PR. Rerun all five required gates per exact head on a permitted host. |
| Deploy | None |
| Production | Unverified |
