# CareerOS private beta review · 18 December 2026

**Review candidate only.** Code head `88b501a67644a12bdcc903e841bc18a27603e3c6` on `astra/acceptance-review`. The next branch `astra/relay-checkpoint` changes documentation only. Local main and origin/main both resolve to `08091cf55dfc65cef894dc3fd30027f2343b43b4`. The last remote check failed DNS resolution. Reconcile with GitHub before relying on the stack. The prior independent review and baseline are recorded in astra-continuation.md.

| Verification | Evidence |
| --- | --- |
| Local | 879 tests passed in 140 files on 88b501a. Lint and typecheck passed. Both default builds failed. Diagnostic builds and runtime checks passed. Real sandbox and browser acceptance outstanding. |
| CI | Unknown. No new push, PR, independent approval or merge. |
| Deploy | None. No hosted schema or configuration changes. |
| Production | Unverified. No production account or live workflow used. |

## Reproduce and review

1. Use a separate directory. The complete bundle can be recovered offline with the commands below. Its origin is a local bundle. Retain the original GitHub checkout separately. Compare against the latest verified main before retargeting any branch. Never overwrite changed refs.

```sh
git clone -b astra/relay-checkpoint CareerOS-Review.bundle CareerOS-review
cd CareerOS-review
git fsck --full
git rev-parse origin/astra/acceptance-review
git diff --stat origin/astra/acceptance-review HEAD
git switch --detach 88b501a67644a12bdcc903e841bc18a27603e3c6
git status --porcelain
```

2. In each clean topic worktree run `npm ci`, `npx vitest run`, `npm run lint`, `npx tsc --noEmit`, `npm run build` and `npm run build:pages`. Run the five gates before every push. Record the exact SHA and status of each. Recheck the base and diff after retargeting. No direct pushes to main. Review the previous branch as the base for each small PR. Claude reviews independently before any merge. Hold the six migration branches until the owner resolves the database review. No hosted execution.
3. Use the disposable project in [sandbox.md](../../sandbox.md) and [the acceptance runbook](../../acceptance-runbook.md). Check at least 10 GB free and stop any earlier disposable stack first. Run `npm run sandbox:reset`, `npm run sandbox:dev`, then `CAREEROS_AXE=1 npm run sandbox:browser` with Playwright, Chromium and the axe integration installed. Preserve screenshots, axe output, verified commit and logs in a private durable folder. No raw Auth logs, account keys, local settings or credentials. The browser runner cannot issue a permission. The owner must control the separate permission and submission pass.

## Exact local evidence

Node 24.22.0 and npm 11.19.1. The integrated test count is 93 above the independently reported 786 on Phase 0 and 123 above the original 756. Dependencies were reused locally with matching lockfile. A fresh CI install is outstanding. See [gate results](gates.txt). No claim that every intermediate topic passed every gate.

| Code | Tests | Lint and typecheck | Default server and Pages | Webpack server, runtime, Pages |
| --- | --- | --- | --- | --- |
| 3c5961f | 810 | Pass | Port denied | Pass |
| b382748 | 832 | Pass | Port denied | Server and runtime passed. Export correctly failed on the missing mode badge. |
| 9602b32 | 834 | Pass | Port denied | Pass |
| 443ff55 | 873 | Pass | Port denied | Pass |
| 88b501a | 879 | Pass | Port denied | Pass |

The default CSS worker failed binding a port with OS error 1. The alternate checks validated emitted CSS, the actual built DOCX parser on valid and invalid input, and a public export with only home, quest and tracker. No private login form or workspace destination was found by the export checker. On macOS, `node scripts/sandbox/pdf-check.mjs` rendered and classified all four local fixtures. That result covers only those documents. Neither a PDF check nor a static build verifies the live UI.

## Acceptance coverage

| Step | Executed evidence | Still open |
| --- | --- | --- |
| 1. Signup and guest | Auth action tests, guest confirmation across rerender and changed user, installed PKCE SDK against simulated HTTP | Real local signup, conversion, email recovery, replay and expiry |
| 2. Onboarding | Track switching, opt-out, Help and next-action ordering | Live keyboard, saved plan and four-width captures |
| 3. Discovery | Deliberate save, duplicate handling, focus and SQL journey | Verify browser focus and persistence on the running stack |
| 4. Qualification | Exact passage selection, unsupported sources stay unknown, edits revoke approval, recommendation regressions | Human interpretation, real browser evidence |
| 5. Résumé | Confirmed evidence, dates, numbers, ownership, duplicate and removed lines, file substitution, approval RLS, rendered fixtures | Owner visual comparison and actual Storage round trip |
| 6. Prepare | Claim and draft regression tests, fact revisions, instruction locks, legal owner gate, résumé identity and UTC deadline logic | One signed-in journey with manual verification of writing quality |
| 7. Assisted portal | Form interaction test stops before submit. In-process actions and PostgreSQL test the local fixture and scoped grant | Owner-run real local Auth, PostgREST, expiry and concurrent attempt checks |
| 8. Receipt | PGlite checks pending, recovery, forged or foreign receipt denial and idempotent confirmation | Browser interruption and two-tab capture |
| 9. XP | Generic stage, import, side income, receipt retry, rejection, recreated requisition, RLS and level boundary | Real signed-in ledger and visual state |
| 10. Persistence and isolation | Database isolation, immutable review records and atomic import rollback | Reload, sign-out and cross-owner pass on this exact tree |

The SQL tests exercise PostgreSQL through PGlite with synthetic identity, storage and RPC boundaries. The scripted 19-route, four-width browser suite is **unrun** here. No screenshots, axe result, screen-reader pass, forced-colors pass, human zoom or owner visual approval are claimed. The guide artwork specimen is separate from route evidence.

## Review findings and limits

- The shared shell uses ink, cream and red, system type, five original track guides, a professional toggle and reduced motion. Professional mode is session-local. Existing long-form tracker, contacts and qualification areas keep their quieter paper surfaces. Assess contrast, 44 px targets, navigation order, clipping and consistency on real devices.
- Corrected the Phase 1 metadata failure, lost focus after failed discovery saves, unmounted guest confirmation, hidden static demo badge and outdated Help. Added diagnostics that classify CLI failures without disclosing output. The browser runner checks visible outcomes, not just successful requests.
- Six HELD changes cover candidate facts, atomic import, policy, sandbox permissions, PDF review history and submission progress. The fictional portal SQL belongs only to the disposable reset. No live grant, provider, message, portal connection, payment or deploy was used.
- The readiness record still uses separate reads and a write. Test races on the real host. The fictional portal rechecks current data and permission in its database transaction. Further test concurrent policy and file changes, actual JWT claims and short-lived permissions. A missing migration can make dependent actions unavailable.
- Confirmed source wording is preserved. Language checks and title-based classification are heuristics. Advisory writing and self-review scores cannot establish factual accuracy. Progress uses the existing owner-report policy with receipt deduplication. Without stable identifiers, duplicate recognition is limited. The ten-confirmation threshold is a display choice, not statistical significance.
- Human actions, live integrations and visual approval remain open. Phase 5 is held until Phases 0–4 merge. The next three priorities are exact-head gates and reconciliation, disposable owner-operated acceptance with screenshots, then independent review and fixes before any merge.

## Review order

Each branch below builds on the previous row. See [the run log](../../astra-run-log.md) for behavior and per-topic validation.

| Branch | Head | Base |
| --- | --- | --- |
| astra/prepare-readiness | 9e03f4c | 08091cf |
| astra/prepare-claims | 0e9f8c5 | 9e03f4c |
| astra/candidate-facts | abf7ce1 | 0e9f8c5 |
| astra/atomic-import | 60cb08f | abf7ce1 |
| astra/ready-version | 3720db1 | 60cb08f |
| astra/operating-policy | 908ea26 | 3720db1 |
| astra/sandbox-authorizations | e94b001 | 908ea26 |
| astra/policy-reasons | 3c5961f | e94b001 |
| astra/phase1-checkpoint | f89fc3c | 3c5961f |
| astra/command-shell | 42b1148 | f89fc3c |
| astra/first-step | 261e84e | 42b1148 |
| astra/quest-workflows | c32f544 | 261e84e |
| astra/local-recovery | 9b6a2b0 | c32f544 |
| astra/accessible-journey | d848c60 | 9b6a2b0 |
| astra/public-demo-check | 9602b32 | d848c60 |
| astra/draft-providers | b468930 | 9602b32 |
| astra/resume-evidence | 8032e67 | b468930 |
| astra/pdf-approvals | c460709 | 8032e67 |
| astra/letter-studio | 9c4cbbe | c460709 |
| astra/posting-evidence | 94d3eb7 | 9c4cbbe |
| astra/submission-progress | 0f22eeb | 94d3eb7 |
| astra/outcomes | 64b1f42 | 0f22eeb |
| astra/fictional-portal | 263d07c | 64b1f42 |
| astra/assisted-simulation | 443ff55 | 263d07c |
| astra/acceptance-review | 88b501a | 443ff55 |
| astra/relay-checkpoint | Documentation tip | 88b501a |
