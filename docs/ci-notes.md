
## Known pitfalls and fixes

- **Deadline time read in the server's timezone (fixed 2026-12-09).** `new Date('2026-12-10T17:00')`
  (a `datetime-local` value) is parsed in the host timezone, so a UTC server stored Chicago deadlines
  six hours early. Use `zonedWallTimeToUtc` from `lib/zoned-time.ts`, which converts from the stated
  IANA timezone and rejects DST gaps and overlaps. Run its tests under more than one `TZ`
  (e.g. `TZ=America/New_York npx vitest run lib/zoned-time.test.ts`).
- **Hosted migrations applied through the Supabase dashboard are not recorded in
  `supabase_migrations.schema_migrations`.** Reconcile the history before using `supabase db push`.
- **Flaky: asserting an effect right after `findBy…` (fixed 2026-12-12).** `router.refresh()` runs in a
  `useEffect` after the success status renders, so a slow runner can assert before it has run. Wrap such
  assertions in `waitFor`. Seen once in `ResumeLibraryWorkspace.test.tsx` (CI run 49031352541).
- **Every button dead on the local sign-in page (fixed 2026-12-16).** The sign-in flow is pinned to
  `http://127.0.0.1:3102` (`APP_ORIGIN`, Supabase callback), but `next dev` blocks all dev assets from
  any origin other than `localhost`, so React never hydrated: no Menu, no Next/Skip, no sign-in.
  `allowedDevOrigins: ["127.0.0.1"]` in `next.config.ts` fixes it. Symptom to look for: forms render
  but the browser console shows `WebSocket ... /_next/hmr failed`.
- **Restricted local build host (2026-12-16).** Both default Next builds on baseline and Phase 0 failed while the Turbopack CSS worker attempted to bind a local port (EPERM). The same host denied a standalone loopback listen. `npm run build:webpack`, then `npm run verify:build`, then `npm run build:pages -- --webpack` provide separate diagnostic evidence. They do not replace either default gate. Restore the regular route tree before typechecking and never run server and static builds concurrently in one worktree.
- **Evicted working files (2026-12-16).** File-synced storage evicted tracked files under low free space, causing read timeouts and TS6053. Replaying the same tests in a clean local worktree succeeded with the original timeouts. Keep dependencies and build caches out of synced storage when possible. Preserve refs in a verified Git bundle before moving worktrees.

### Phase 1 relay · 17 December 2026

The restricted worker still denies Turbopack CSS port binding on both default builds. The Webpack alternatives and built artifact verification are diagnostic evidence only. See docs/evidence/2026-12-17-phase1/README.md. Keep the normal gates and verify them on a capable host before pushing.

### Local beta review · 18 December 2026

The public export now checks the emitted HTML after source restoration. A missing demo mode on trailing-slash routes surfaced on b382748 and was fixed on 9602b32. Worker port binding remains blocked on both default builds here. Use the exact-head evidence in docs/evidence/2026-12-18-relay and rerun all gates on a port-capable host. Do not treat a successful alternative build as permission to push.
