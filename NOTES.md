# Discover Milestone — Verified Local Build + Source-Level Correction

**Status:** Implemented locally; source writer `sa-0-417bf6e8` finished at session end; parent review completed.

**Verified (not assumed):** 478 tests / 69 files pass; lint/typecheck/diff pass; 193-file restore-verified baseline preserved; 16 new files + 3 targeted edits; source preservation JSON confirms source files unchanged.

**Live verification preserved:** Greenhouse (Cloudflare/Figma/Affirm) 200 + counts verified; Lever (Spotify list/detail/page) 200 + count verified; Lever pagination equality verified; Plaid 404 preserved as failure; Oscar held until evidence confirms ATS linkage.

**Source-level correction completed:** the duplicate-check cap failure was reproduced at RED; persistence fixed to use `select(COLUMNS, {count:'exact'})` with numeric cap + `manual.data.length`; new test `refuses duplicate checking when a server row cap hides a matching manual record` passes; SQL verified with real PGlite (legacy preserved, identity enforced, both-owner positive, cross-owner denial, negative control detects weakened policy); archive preserved at `...211833`.

**Not run / not claimed:** isolated production build, preview rollout, real signed-in browser lifecycle, native PDF rendering, OS Save, new-library live two-owner isolation, real sourcing beyond the verified feed, qualification/recruiter/design milestones.

**Not authorized / not performed:** hosted SQL apply, credential/model changes, paid provider/account/credit use, personal resume ingestion, submissions/outreach, Git publishing, public deployment, recurring tasks, always-on executor.

**Boundaries preserved:** no source edits outside approved new/targeted paths; no root `.next` switched; no live preview interrupted; existing modern auth/config/material preserved; approval required for hosted DB/stored changes.

**Evidence:** `/Users/duality/Library/Cache/..., workspace evidence folders, full reports at /Users/duality/.hermes/workspaces/careeros-discovery-20261022/`.

Next decision needed: approve exact hosted SQL or proceed independently to M2 Help / qualification spec / shared-shell cleanup per standing progress rule.