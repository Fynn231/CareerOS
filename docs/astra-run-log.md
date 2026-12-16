# Questions for the owner

- None blocking local development. Hosted schema changes, deployment, provider selection, live integrations and visual approval remain with the owner. No runtime authorization requested or assumed.

## 2026-12-16 | Phase 0 | Isolated baseline

- Starting point 6c465e9cbabe017184ca6d274679a218ff45ab52 (PR 34). GitHub DNS failed. Imported the GitHub remote-tracking main ref via a full local bundle into a separate repo with the requested GitHub origin. Git fsck passed. Re-fetch and check ancestry before publication. No changes to pre-existing checkouts.
- Branch astra/phase-0. No PR yet. Read all six documents in request order, architecture, CI notes, recovery notes, migrations and acceptance runbook. The ten actual migrations supersede the runbook's older eight-row inventory.
- Node 24.22.0. Offline npm ci lacked a cached tarball. Used an isolated copy of installed dependencies from a checkout with a byte-identical lockfile. npm ls --depth=0 passed. Unmodified code passed 756 tests in 110 files, lint and tsc --noEmit.
- Local build and browser constraints tracked below. CI unknown. No deployment. Production unverified.
- Next implement the isolated migration replay, fictional seed, sandbox guard, acceptance and guest upgrade. Keep browser, database, and test double evidence separate.
- Both default builds failed on the unmodified branch with Turbopack's CSS worker bind EPERM. Webpack server build, bundled CSS and DOCX verification, and Webpack static export passed. The three public routes were present. These fallbacks do not clear the requested default gates.
- 0.1 on astra/backend (base main). Moved build work to local scratch because workspace files were evicted during tests. Created isolated Docker CLI reset and a shared PDF/fixture seed. Local CLI unavailable and Docker socket denied. Loopback bind failed with EPERM. The reset stopped without creating any users. Auth, Storage HTTP, browser acceptance and screenshots remain blocked.
- Passed the new PGlite integration test and typecheck. Two fresh databases replayed all ten migrations. Both fixture owners read their own rows and private bytes. Cross-owner writes, mislinked selection and anonymous reads failed. SQL uses simulated Auth and Storage contracts. No hosted actions. Next guard the connection and discovery paths before sandbox UI use.
- 0.1 commit 4e900c5. First run in the file-synced workspace timed out loading evicted SQL files. The identical test passed in local scratch without changing timeouts. Removed redundant generated dependency/build copies after an ENOSPC error.
- 0.2 astra/guard stacked on astra/backend. Only the exact sandbox API origin is allowed when the flag is present. Unknown flags close access. The dev launcher validates local settings, the SDK refuses redirects, backend diagnostics reject hosted URLs and live job requests stop before fetch. Typecheck, lint and 32 targeted tests passed after cleanup. No PR or hosted change. Next add executable journey evidence.
