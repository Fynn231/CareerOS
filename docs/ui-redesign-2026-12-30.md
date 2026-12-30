# UI redesign, step 1: two palettes and a shared shell (2026-12-30)

Branch `claude/ui-redesign`, built on Astra's `astra/hunt-relay` (5085c71) with `main` merged in.
UI only: no logic, action contract, schema or security boundary changed.

## What changed
- **Semantic tokens** in `app/globals.css`. Light: parchment, card stock, ink, antique gold (bronze `--accent-text` for small text).
  Dark: obsidian and black, rich purple (`--accent`), lavender (`--accent-text`). `--accent` is reserved for the next action.
- **Legacy `--cos-*` names** now resolve through those tokens, and the Tailwind palette keys used in the app
  (white, stone, slate, teal, amber, rose) are remapped to them, so older workspace pages follow the theme.
- **Theme choice**: `ThemeScript` sets `data-theme` before first paint from `localStorage["careeros-theme"]`,
  falling back to the system preference; `ThemeToggle` (header) switches and remembers it.
  Expressive / Professional presentation is independent of colour mode.
- **Shell**: ink header band in both themes, accent underline, theme toggle, tighter tablet layout.
- **Home / Quest Board / Help / Tutorial / Login / Today / Discover / Prepare** restyled through tokens.
- **Typography**: Iowan Old Style / Palatino / Georgia display serif (system fonts, no runtime font requests).
- **Language**: Home now frames the player as the hero, jobs as encounters and the five guides as mentors.
- Route changes use a short cross-fade (`@view-transition`) where supported, off under reduced motion.

## Not done yet (honest list)
- Rewrite of the Quick start tutorial flow, comparison view and Today/Discover layouts beyond re-colouring.
- Per-mentor coaching roles, loadout language through Prepare/Resume screens.
- Human accessibility checks (VoiceOver, forced colours, 200% zoom). Safari and Firefox not run.
- Screenshots of authenticated workspace pages (no Supabase in this sprint).

Screenshots (1440 / 768 / 390 / 320, light and dark) were captured with headless Chrome over CDP and saved outside the repo.
