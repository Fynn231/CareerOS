# Verified recovery and runtime checkpoint — 2026-10-24

- Durable active checkout: `/Users/duality/Documents/Codex/2026-10-23/github-plugin-github-openai-curated-remote-4/work/careeros-active`.
- Branch: `codex/sprint-2-recovered-20261024`; recovery commit `7effb1d` includes all six restored fixes and the historical handoff. See `git log -2` for the runtime-fix checkpoint added after it.
- All preservation checksums and the original six-file patch match. `git fsck --full` passes in this bundle-restored checkout; the complete original ancestry is recovered. Canonical checkout and earlier backups were not altered.
- Origin is GitHub (not the canonical local checkout). DNS still prevents current remote verification. Nothing has been pushed or merged.
- Recovered tests: 580/580 pass. Webpack production build and its generated route typecheck pass. Fresh full lint/typecheck/test evidence is saved with the recovery artifacts.
- Found/fixed: overescaped Webpack global stylesheet regex. Production CSS now demonstrably includes actual Tailwind utilities, rather than trusting compilation alone.
- Found/fixed: actual Webpack-bundled DOCX worker failed module resolution despite source tests passing. A separate native application-root resolver now handles numeric bundled module IDs, while static references preserve output tracing and existing parser bounds. Production build is warning-free. Real bundled worker extracts synthetic literal text and rejects an invalid archive.
- `npm run verify:build` reproduces emitted-CSS and actual built-worker checks offline. It imports the route's registrations but issues no request, upload or auth operation. Node may emit a harmless module-type warning for the synthetic TypeScript fixture; do not add global package module settings just to silence it.
- Real browser/authenticated persistence/mobile/art-crop acceptance remains BLOCKED/UNVERIFIED; the previous local listen and browser file-URL policy failures were not repeatedly retried or evaded.
- See `docs/acceptance-runbook.md` for exact local preview and primary journey/privacy/visual cases. `scripts/acceptance-schema-readonly.sql` is metadata-only SQL for the intended Supabase project. No hosted migration/config/data change or live test fixture was made. Resume-library and discovery-identity hosted readiness remains UNKNOWN.
- Next: run the real production server on a host that permits local HTTP, perform the documented browser lifecycle with an approved disposable setup, inspect actual character crops, and obtain read-only hosted schema/config readback before proposing missing SQL. Do not add features before these gates pass. Private beta is not yet freshly accepted.

---

# Current recovery checkpoint — 2026-10-24

This section supersedes the historical handoff below.

- Active durable checkout: `/Users/duality/Documents/Codex/2026-10-23/github-plugin-github-openai-curated-remote-4/work/careeros-active`.
- Active branch: `codex/sprint-2-recovered-20261024`, based on preserved implementation 6fce708.
- All five preservation checksums match. Full bundle clone and `git fsck --full` pass; the previously missing f749614 ancestor is available in this new checkout. No original repository was repaired, reset or merged.
- All 240 source archive files restored. Before any edit, the tracked diff matched the preserved six-file patch byte for byte. Historical handoff was also restored. Originals remain untouched.
- `origin` now points to https://github.com/Fynn231/CareerOS.git. The recovery bundle is retained as `preservation-bundle`.
- Current GitHub recheck failed DNS; no push performed. Browser/local-port restrictions from the previous session remain acceptance blockers, not successes.
- A recovered Webpack regex used a double escape before `.css`, so successful compilation alone did not establish that the Tailwind loader ran. The rule is corrected; full checks and emitted-CSS verification are next.

---

# CareerOS handoff — 2026-10-24

## Resume location and Git state

- Active repository: `/tmp/careeros-direct-20261023` (temporary; preserve from the source archive before cleanup).
- Active branch: `codex/sprint-2-verification`.
- Latest implementation commit: `6fce7082932986a6d9dd0b4c0a7c43ce6e543de0`.
- Sprint 1 branch: `codex/private-beta-journey-recovered`; baseline snapshot: `0240c0817dcbfd41edf1c221aa37e5dab5bd1291`.
- Canonical checkout: `/Users/duality/Developer/CareerOS`. It contains substantial uncommitted prior work and was not modified or merged. Its 230 source-file hashes matched the preserved baseline at the Sprint 2 check.
- `origin` in this isolated clone points to the canonical LOCAL checkout, not GitHub. Do not push to origin accidentally.
- Last successful GitHub API check: recovery branch absent, commit 6fce708 returned “No commit found”. No implementation push occurred. Latest remote recheck failed DNS (`Could not resolve host: github.com`); current remote state cannot be verified.
- Latest local history traversal reports missing ancestor object f74961487e436bb208a318409d6a9522d233a5bf. HEAD and working files remain readable. Preserve archives; verify/restore Git history from the existing complete bundle in a NEW checkout before any integration. No reset or repair was attempted.
- This handoff is committed alone; the six Sprint 2 files below intentionally remain uncommitted. A documentation-only remote push is not possible here: network is unavailable and the development ancestry was never published.

## Implemented in 6fce708

Explicit submission date/confirmation in preparation; owner/session/origin validation and conditional saved-stage updates; job-context recruiter-contact links; dark Today/preparation/Help/tutorial styling; clearer navigation/demo labels; expanded Help/glossary; three original generated encounter portraits with accessible labels and vector fallbacks. No automatic outreach or employer submission.

## Uncommitted Sprint 2 changes (preserve exactly)

```text
 M app/login/page.test.tsx
 M app/login/page.tsx
 M app/workspace/contacts/page.test.tsx
 M app/workspace/contacts/page.tsx
 M next.config.ts
 M package.json
```

- `next.config.ts`: scoped existing Tailwind loader on Webpack global CSS; keeps Turbopack config.
- `package.json`: adds `build:webpack` (`next build --webpack`). No dependency installation/change.
- Login page/tests: use Promise-only searchParams required by generated Next route types.
- Contacts page/tests: remove optional/default whole props argument; update direct test calls to pass `{}`.

## Verified evidence and limits

- Sprint 1: 580 tests / 80 files passed; lint, ordinary typecheck, CSS parse and diff checks passed.
- Sprint 2: `npm run build:webpack` completed compilation, generated Next route typecheck, 10 static pages and all routes. Log: `/tmp/careeros-sprint2-webpack2.log`.
- Webpack warns about dynamic require tracing in `lib/resume-library-files.ts`; parser dependencies appear in emitted NFT trace, but built DOCX worker runtime has NOT been smoke-tested. Do not equate tracing with runtime proof.
- The full test suite/lint were NOT rerun after these six Sprint 2 edits. Next's generated route typecheck passed as part of the successful Webpack build.
- Default Turbopack build fails on sandbox CSS-worker socket binding (EPERM). Webpack provides a compiling alternative, not a usable preview by itself.
- Local HTTP listen fails (EPERM). Browser localhost returned connection refused; file preview was rejected by browser security policy. No bypass was attempted. Desktop/mobile/keyboard/reduced-motion/portrait cropping acceptance remains incomplete.
- Read-only Supabase diagnostic using existing public config returned Network failure. No hosted schema, Storage, auth or persistence claim follows.
- No merge/reset, deployment, migration, hosted data change, account change, paid API, outreach or application submission occurred.
- CareerOS is NOT yet a freshly verified private beta.

## Exact next steps for a fresh Codex CLI / Work session

1. Read this file. Verify branch, HEAD, dirty files and worker ownership. Do not replace the canonical dirty checkout. Verify the source archive and recover a separate checkout from the existing full Git bundle if ancestor objects remain missing.
2. Review the six-file patch; run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build:webpack`. Preserve the production parser warning until a built-output DOCX-worker smoke test succeeds.
3. In a host that supports local HTTP, run `npm run start -- --hostname 127.0.0.1 --port 3210` after the Webpack build. Use the actual app, not an offline fixture. Keep credentials in ignored local config; never log them.
4. On an approved disposable test setup, verify sign-in → discover/save → Today → actual posting → resume upload/selection → explicit submission confirmation → tracker reload → linked contact → follow-up → reload/sign-out. Opening/preparing must not mark Applied. Test a second owner cannot read/change the first owner's rows/files; preserve user data and clean only approved fixture records.
5. Inspect all primary pages at desktop and 390px/320px widths; keyboard/focus/reduced motion; all three art crops and asset loading/performance. Source art is 3.1 MiB and has not yet been optimized.
6. Read-only hosted schema inspection must establish exact missing migrations/config before seeking approval. Likely remaining proposals: `20261022010000_create_resume_library.sql` (private bucket, documents and selections) and `20261022020000_add_application_discovery_identity.sql`. Their actual hosted presence is UNKNOWN here. Also check applications, hardening, follow-ups, contacts, resume references and planned-date migrations. Do not reapply from filenames alone or alter a pre-existing bucket.
7. Recheck GitHub state. Publishing implementation commits requires explicit approval; this handoff request authorized documentation-only publication. Never claim 6fce708 was pushed without remote readback.

## Preservation artifacts

Under `/Users/duality/Documents/Codex/2026-10-23/github-plugin-github-openai-curated-remote-4/outputs/`:
- `careeros-direct-6fce708.bundle`: previously verified complete Sprint 1 Git history.
- `careeros-sprint2-source-handoff.tar.gz`: current source snapshot, including this handoff and dirty fixes; no node_modules/build caches/private env.
- `careeros-sprint2-uncommitted.patch`: six-file working diff.
- `CareerOS-HANDOFF.md`: convenient handoff copy.
