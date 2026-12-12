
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
