# CareerOS engineering review · December 25, 2026

The starting point is PR 49 at `84f5b7aa35f33c2b6b16c5f14355903b0f26d52e`. Its Git tree matches the reviewed runner fix `6b86053`. The previous independent report belongs to that tree only. DNS prevented a fresh GitHub fetch. Check for later changes before using these branches.

## Review order

Each branch adds one commit to the preceding row. Keep the commits separate when opening PRs.

| Branch | Head | What to check |
| --- | --- | --- |
| astra/capture | ecc4baa | Manifest V3 permissions, editable fields, fragment removal, manual review and owner isolation |
| astra/fixture-contacts | d53e062 | Optional fictional suggestions and editable contact draft |
| astra/board-registry | 4f4941c | Provider configuration and HELD database allowlist |
| astra/demo-smoke | 5cf6a34 | Comparison against an exact approved public export |
| astra/fixture-reconciliation | f07b725 | Synthetic inbox and calendar facts in Operations |
| astra/portal-regressions | 6132042 | Expired permission denial and a second browser tab with stale facts |
| astra/dec25-relay | Documentation tip | Evidence, run log and acceptance notes |

## Verification

[Sanitized gate results](gates.txt) cover the clean integrated code commit `61320423ac200ee88e3efd01ef6fd2e9d89b4fec`. The relay commit adds documentation only. Individual branch gates and independent review are pending. Dependencies were reused from the prior reviewed installation with the same lockfile.

| State | Evidence |
| --- | --- |
| Local | 916/916 tests across 147 files, lint and typecheck passed. Both required default builds failed at worker port binding with OS error 1. Webpack server and static builds, emitted CSS, DOCX worker and four PDF cases passed. Local replay of the Webpack export matched 17 files including three routes and rejected altered JavaScript. No Docker, real Supabase or browser acceptance on this head. |
| CI | No push or PR. No CI result for the new code. |
| Deploy | None. No live artifact requested. |
| Production | Unverified. No hosted schema or account changes. |

The initial integrated run passed 915 of 916. A route title declaration missed the metadata convention. The capture page now follows it and the original test remains intact. The final capture branch also adds a disposable owner-scoped transaction to serialize saves of the same clean URL. SQL tests cover repeat and conflict outcomes. Verify concurrent saves separately with real sessions.

## Scope and limitations

- [Job capture](../../job-capture.md) targets the local sandbox only. The popup can read the clicked tab. It does not store history, observe navigation or read form fields. Review all three fields before saving. Link filtering cannot prove that an arbitrary path contains no private data. No extension was installed on the owner's machine.
- The contact directory receives the selected company, returns only fixed fictional entries and leaves addresses blank when unknown. The person still has to review and create the contact. No paid lookup or external message.
- [Board registration](../../discovery-boards.md) was exercised with two fictional providers' responses and PGlite using synthetic user identities. No additional live employer was enabled. The eighth HELD migration only seeds the three existing keys. Operator approval of any hosted change remains separate.
- [The Pages comparison](../../pages-acceptance.md) was tested against synthetic responses. Leave the manual protected workflow untouched until the owner authorizes release. Compare the actual artifact after release.
- Inbox and calendar comparison only accepts local structured fixture facts. It has no real connection, write, send or permission grant path. Matching evidence produces a review link. It cannot create a confirmation.
- The expired-grant case runs inside a disposable in-process PostgreSQL test. The runner never grants itself permission. A human owner controls any local simulation permission. No real portal, payment, production or third-party action is authorized.
- The reviewer still needs to verify the inverse lock ordering with two PostgreSQL connections, real tabs, expiry under real Auth, accessibility and the extension popup. The browser script checks 20 routes at four widths and additional interactions when run. No new screenshots or live browser result are claimed.

## Resume

Clone the complete bundle into a new folder. The clone's origin is the bundle. Keep the GitHub checkout separate and compare current main before retargeting. Do not overwrite changed refs.

```sh
git clone -b astra/dec25-relay CareerOS-2026-12-25.bundle CareerOS-review-25
cd CareerOS-review-25
git fsck --full
git rev-parse origin/astra/portal-regressions
git diff --stat origin/astra/portal-regressions HEAD
git switch --detach 61320423ac200ee88e3efd01ef6fd2e9d89b4fec
```

Use Node and npm with the checked-in lockfile. On a host with GitHub access, verify every proposed head with the five required gates before pushing. Do not use Webpack diagnostics in place of either required gate. Record exact SHA, logs, independent review and CI per PR. Do not merge unreviewed changes.

For the live local acceptance pass, start only with 10 GB or more free and working Docker, Supabase, loopback ports, Chromium and Playwright. Follow [sandbox setup](../../sandbox.md) and [the acceptance runbook](../../acceptance-runbook.md). Keep fictional screenshots and sanitized results outside disposable directories. Never include a session, live contact, real posting or credential in evidence.
