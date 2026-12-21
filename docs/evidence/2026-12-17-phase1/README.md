# Phase 1 relay · 17 December 2026

Integrated code at 3c5961f2b051f2414ee0b549a62513eaa6e34a0e. Node 24.22.0 and npm 11.19.1. Dependency tree copied from the independent review checkout with an identical lockfile because the registry and GitHub were unavailable. No fresh npm ci here. All new migrations are HELD. No external authority, hosted data, deployment or third-party actions.

| Local gate | Result |
| --- | --- |
| npx vitest run | 810 passed in 123 files, 30.00 seconds. Net 24 more than the 786 reported in Phase 0. |
| npm run lint | Exit 0 |
| npx tsc --noEmit | Exit 0 |
| npm run build | Exit 1, Turbopack CSS worker port binding denied, OS error 1 |
| npm run build:pages | Exit 1, same port restriction |
| npm run build:webpack | Exit 0 |
| npm run verify:build | Exit 0, built CSS and synthetic DOCX worker checks |
| npm run build:pages -- --webpack | Exit 0. Static export only. |

Earlier integrated head d9d4c76 had 809 passes and one failed page-title convention assertion. Fixed the route metadata in e94b001. No title tests changed. The alternate builds do not replace the two failed gates. No pushes, PRs or merge. CI unknown. Deploy none. Production unverified.

## Review order

| Branch | Tip | Base | What to verify |
| --- | --- | --- | --- |
| astra/prepare-readiness | 9e03f4c | 08091cf | Missing answers, legal owner step, changed saved ID and rejected requests |
| astra/prepare-claims | 0e9f8c5 | 9e03f4c | Sentence highlights, wrong company, local draft reset, no rewrite |
| astra/candidate-facts | abf7ce1 | 0e9f8c5 | HELD. RLS, corrections, stale fields and planned credentials |
| astra/atomic-import | 60cb08f | abf7ce1 | HELD. Verify a late constraint failure rolls back the entire import and a lost response stays uncertain |
| astra/ready-version | 3720db1 | 60cb08f | Changed, deleted and imported label-only documents require review. Real selections restore Ready |
| astra/operating-policy | 908ea26 | 3720db1 | HELD. Current revisions win, mandatory fields survive omitted inputs and policy blocks only the affected item |
| astra/sandbox-authorizations | e94b001 | 908ea26 | HELD. Includes e9dab64. Fictional permissions only, no real grant path |
| astra/policy-reasons | 3c5961f | e94b001 | Holds suppress Ready without dropping open invitations. Owner instructions stay out of CSV |

## Independent acceptance still needed

1. Verify GitHub main and compare against 08091cf55dfc65cef894dc3fd30027f2343b43b4. Import the bundle into a fresh clone containing this base with git fetch followed by the bundle path and the quoted refspec 'refs/heads/astra/*:refs/heads/astra/*'. Check out astra/policy-reasons. Verify the exact head before testing. If upstream moved, reconcile changes and record the new hashes. Use clean worktrees and npm ci. Each branch requires all five gates before push and independent review before merge.
2. With 10 GB free and no other disposable stack running, follow docs/sandbox.md. Run npm run sandbox:reset and npm run sandbox:dev. On the same revision run npm run sandbox:browser with Playwright and Chromium installed. Verify localhost guards and all four HELD migrations on the disposable sandbox. The PGlite tests exercised real constraints and SQL with synthetic JWT, Auth and storage boundaries. They did not test PostgREST, Docker or genuine Auth sessions.
3. Check the new browser assertions at 1440, 768, 390 and 320 widths. The journey checks facts, instructions, a pasted draft, legal review, selection change and restoration, pending submission and evidence. The added simulation route is read only during capture. Use a fictional sandbox account for reviewer-driven issue, revoke, expiry, simultaneous reservation and JWT checks. Confirm no real permission is possible. Verify the fresh account, guest, keyboard, text spacing, VoiceOver, forced colors, zoom and reduced motion. Save evidence outside disposable directories. Never record credentials.
4. Recheck the transport boundary, Supabase grants, claim fields and REST counts before any claim of integration success. Verify that the account form works with more than one open tab. Limitations include no persisted manual checklist, heuristic letter checks, a nontransactional read-before-write in Prepare, bounded reads that fail closed beyond the REST row limit, and no end-to-end fake portal adapter yet. Missing migrations can disable these paths. No deployment is proposed.
