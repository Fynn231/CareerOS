# M2 — Help, tutorial & navigation clarity (CareerOS child)

**Milestone:** M2 (Help/tutorial/navigation clarity) — independent child of the CareerOS workstream.
**Boundaries:** content + tests only. No new server actions, no hosted DB/backend changes, no auth/proxy/globals changes, no real resumes, no M1/M4 writer source edits.

## 1. Scope

- Help content at `app/workspace/help/` — a static help page + panel covering demo modes, the private workspace, workspace tasks, fictional-data limits, keyboard/screen-reader behaviour, and data privacy.
- Brief tutorial content at `app/workspace/prepare/tutorial/` — a quick-start guide for the private application prep workspace.
- Navigation cleanup in `components/CareerShell` — dropped the redundant header tagline (`Career operations / Quest log`) and its CSS; all nine destinations, the skip link, the mode badge and the mobile menu are preserved.
- Tests: `tests/help.test.tsx`, `tests/tutorial.test.tsx`, and two new navigation assertions in `components/CareerShell.test.tsx`.

## 2. Files created

| Path | Purpose |
|---|---|
| `app/workspace/help/help-panel.tsx` | Help panel (client component, static content) |
| `app/workspace/help/page.tsx` | Server page route for `/workspace/help` |
| `app/workspace/help/help.module.css` | Help page styling |
| `app/workspace/prepare/tutorial/tutorial-panel.tsx` | Tutorial quick-start panel |
| `app/workspace/prepare/tutorial/page.tsx` | Server page route for `/workspace/prepare/tutorial` |
| `app/workspace/prepare/tutorial/tutorial.module.css` | Tutorial styling |
| `tests/help.test.tsx` | Help panel tests |
| `tests/tutorial.test.tsx` | Tutorial panel tests |
| `components/CareerShell.test.tsx` | Two new navigation assertions (caption removed, 9 destinations + active) |

## 3. Files modified

| Path | Change |
|---|---|
| `components/CareerShell.tsx` | Removed the `Career operations / Quest log` header tagline (duplicate chrome) |
| `components/CareerShell.module.css` | Removed the `.caption` rules that rendered it |
| `components/CareerShell.test.tsx` | Reflect test assertions after the simplification |

## 4. Route preservation

The primary navigation destinations are **unchanged** (9/9):

`/quest`, `/workspace/discover`, `/workspace/prepare`, `/tracker`, `/workspace/today`, `/workspace`, `/workspace/contacts`, `/workspace/resume-library`, `/login`.

No protected routes, auth flow, Today, Library, Discover, or manual resume-references code was touched. The new help/tutorial routes are additive only (`/workspace/help`, `/workspace/prepare/tutorial`) and point at the existing private-workspace destinations.

## 5. Verification

### Tests — `npm test`
- Pre-task baseline: **479 tests / 69 files**.
- Post-task (M2 files only): **488 tests / 72 files** — all passing.
  - `tests/help.test.tsx` — 4 passed (landing page, sections, routes, no external URLs/storage/timers).
  - `tests/tutorial.test.tsx` — 3 passed (5 quick-start steps scoped to the steps nav, workspace links, non-goals).
  - `components/CareerShell.test.tsx` — 2 new passing assertions (no redundant tagline; 9 destinations + single active destination).
- Blocker on the **full** suite: `tests/qualification-evidence.test.ts` (untracked, from the separate M4 qualification milestone) fails to parse (syntax error). This file is outside M2 scope; it is not part of the M2 delivery and was not modified.

### Type check / lint
- `npm run typecheck`: clean for all M2 files. Full-suite failure is again the pre-existing untracked M4 file `tests/qualification-evidence.test.ts`.
- `npm run lint`: clean for all M2 files. Full-suite failure again the same pre-existing M4 file.

### Accessibility / reduced motion (code evidence)
- `careeros-skip` link: Tab reaches it, activates it, and moves DOM focus into the content region (`#careeros-content`).
- `aria-current="page"` on the single most-specific active destination; `aria-label="Current data mode"` on the mode badge; `aria-controls`/`aria-expanded` on the mobile menu button.
- Reduced motion: `.navigation a { transition }` and `.skip { transition }` are disabled under `@media (prefers-reduced-motion: reduce)` in `CareerShell.module.css`.
- `*:focus-visible` outline in `app/globals.css`; header focus ring in `CareerShell.module.css`.
- New help/tutorial pages are static, contain no network requests, no storage access, and no external URLs.

## 6. Notes

- The help page links to `/quest` and `/tracker` for demo-mode context; the tutorial links to `/workspace/prepare`, `/workspace/resume-library`, `/workspace`, and `/workspace/help` — all real private-workspace routes.
- All files created are new content or new tests; no M1/M4 source paths were modified, no auth/proxy/globals were touched, and no real resumes or hosted migrations were used.
