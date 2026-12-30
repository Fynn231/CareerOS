# Claude Code · CareerOS UI handoff

Take ownership of the visual design and interaction polish across CareerOS. Implement it in a new UI worktree, with small reviewable commits. Astra owns job discovery, provider and data contracts, application behavior, scoring and future spreadsheet integration. Review Astra’s changes independently before building on them. Keep your own UI changes separate for independent review.

## Start from the right version

Verify CareerOS-Discovery-2026-12-30.bundle and inspect astra/hunt-relay. Its parent should be 475eb23fb677d28cc95dbcb60c5ae91db832de08. Check the diff against the latest verified main, including the earlier visual stack. Read docs/astra-continuation.md, the six original spec and handoff documents in order, the current run log and the adjacent README. The December 30 owner update in docs/design-direction.md takes precedence for colors and naming. Avoid overwriting any active worktree.

## Design for one continuous journey

Start with a 390 px phone. In the first minute a new visitor should understand the product, pick a track, save a role and see what to practice. A returning user should recognize the next action and reach it without hunting. Make each transition preserve context. Going back from a comparison should feel like returning to the same card. A player should always know the active role and whether they are in a fictional demo, local preparation or a private account.

- Light mode uses warm cream, dark ink and antique gold. Use deeper bronze where small gold text would be hard to read. Dark mode uses black, layered obsidian surfaces and vivid purple with pale lavender for readable highlights. Reserve the strongest accent for the next action. Revisit artwork, focus rings, forms, errors and every hard-coded light surface.
- Build shared semantic tokens. Respect the system preference on first visit, let users override it and remember the choice without a first-paint flash. Keep Expressive and Professional independent of color mode. Preserve reduced motion and forced colors.
- Keep the original five guides and the bold rhythm of a tactical RPG. Give each guide a coaching role. Use original art, editorial type, intentional negative space and short transitions. No traced assets or external runtime fonts. Keep the layout calm around dense forms. Let each screen have one clear primary action.
- The player is the hero. The role is an encounter. Its toughest requirement is the challenge. “Shortlist role” saves it. “Practice challenge” teaches one decision. “Loadout” means a résumé and evidence from projects, coursework or certifications. Keep preparation distinct from verified experience. A rejection costs nothing. No party recruitment, fabricated fit percentages, invented data or new rewards.
- Carry the language from Home and Quest Board through comparison, Discover, Today, Prepare, Tracker and the supporting workspace routes. Make the difference between saving, planning and submitting unmistakable. Preserve provider coverage, uncertainty, errors, keyboard focus, accessible names and the demo boundary. Keep logic changes out of the design diff.

## Show the result

Use fictional data only. No Docker, Supabase changes, real spreadsheets, external calls to job boards, secrets, spending, deployment or merging. Keep the existing authorization rules. Run the five required gates on each exact candidate before any push. Record Local, CI, Deploy and Production separately. For your own UI changes request another reviewer.

Use browser assertions for track selection, shortlist, comparison, retrying a practice question and theme persistence. Test both palettes at 1440, 768, 390 and 320 px. Check keyboard, motion, zoom, contrast, touch targets and horizontal overflow. Save representative screenshots outside disposable worktrees. Report exact commits, checks, restrictions and remaining defects. A mock or jsdom run cannot establish browser or live integration success.
