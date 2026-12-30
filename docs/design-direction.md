# CareerOS design direction

Product and visual direction, collected from the owner's project notes. Read with `docs/master-spec.md`.
Everything here is a **direction, not a finished design**. Where this file says "Astra's call" (or any builder's call),
the builder decides, shows the result, and the owner reacts. Nothing here needs prior approval except the items in
"Needs the owner" at the end.

## Owner update · December 30, 2026

Claude owns visual design and transitions. Astra owns discovery and application behavior.
The light theme pairs warm cream surfaces and ink text with gold accents. The dark theme pairs
obsidian and black surfaces with purple accents and light text. Keep contrast strong on both.
Light and dark are independent of expressive and professional presentation. These palettes are
a design request pending implementation and review.

The player takes on a job challenge. Each requirement asks for a piece of evidence. Guides
coach the player through a decision. A project, course or credential can support a specific
claim in a résumé loadout. A practice answer alone never proves a qualification. Employers
are potential teammates. The obstacle is the task itself. Keep plain actions such as
“Shortlist role” and “Compare two roles” visible. Never describe a job as a party member.

## 1. Who it is for

- **Consumer version:** recent graduates and other low-motivation job seekers (the owner names low-motivation CS grads and
  people not in work or education). Someone who struggles to stay consistent must get one useful action in the first minute,
  without knowing what an agent, API or "operations" is.
- **Power users** (including the owner) get the Operations engine underneath the same records.
- **Recruiters will read this repository.** Keep the code, copy and docs professional and honest.

## 2. Identity

**Persona 5 energy for the whole site, not just accents.** Bold, expressive typography; striking, confident transitions;
layout with attitude (angled panels, strong contrast, big type, sharp cut-ins). Effects should feel **liquid, new-gen and
cool**. Secondary inspiration (principles only, nothing copied): Honkai: Star Rail for character presentation, Genshin for
distinct characters and progression, Arknights for information density.

Combine an RPG quest log's atmosphere with a serious command center's clarity. Do not turn every control into fantasy
decoration, and never make anyone decode the interface.

Hard limits on inspiration:

- **Original work only.** No Persona assets, logos, fonts, screenshots, characters or traced art. Use original shapes,
  type and motion in that spirit. Any font must be freely licensed; note its licence in `public/art/README.md` or a
  `docs/design-credits.md`.
- No remote art or font requests at runtime from the running product (self-host everything).

## 3. Shared shell and vocabulary

All routes share one shell (`components/CareerShell.tsx`): wordmark, persistent navigation, clear active page, consistent
type, borders, buttons, badges, spacing, focus states and motion. A visible mode badge always says which data is on screen:
**Fictional demo**, **Local preparation** or **Private account**.

Pair RPG names with plain words so nobody has to guess:

| Game name | Plain meaning |
| --- | --- |
| Quest Board | Discover roles |
| My shortlist | Roles saved for comparison. Saving never submits an application. |
| Loadout | Résumé and application preparation |
| Quest Log | Application tracking and events |
| Command Center | Today: what needs attention now |

The workspace routes today are Today, Discover, Prepare, Operations, Résumé library, Contacts, Import, Help. Keep those
working while you re-skin and rename; do not break routes, tests or the static demo.

A **professional mode** (less game styling, same data) must exist for anyone who wants it, and the landing page should say
what CareerOS does for a job search, not only how it looks.

## 4. Characters and art

All current artwork is a placeholder. **Both existing sets (the three portrait characters and the later staircase-and-tower
scenes) are scrapped. Replace them freely.** This is the builder's creative call.

- Keep the character idea: distinct characters tied to career tracks. The earlier roster, as concepts only: Cloud Warden
  (cloud, infrastructure, security), Compass Scout (business analysis, consulting, strategy), Orbital Sentinel (software
  engineering, research), plus proposed Cipher Oracle (data analytics, BI) and Forge Architect (product, solutions
  engineering). Rename or reshape as the design needs.
- Art must be **original and licence-clean** (hand-authored SVG/CSS or generated with clear provenance written down).
  No real people, no copied characters.
- Art must never push useful role information (title, employer, location, save/review action) below the first view,
  especially on narrow screens. Reduce artwork height rather than hiding facts.

## 5. Progression and rewards

- **Evidence-based job encounters.** Show attributes such as fit, challenge, opportunity, novelty and reliability with their
  evidence, dates and uncertainty. Keep verified facts, estimates, preferences and unknowns visibly distinct. A score never
  implies a hiring probability and never replaces requirement-level reasoning.
- **XP** rewards explicit, evidence-backed actions, with duplicate protection and caps. Starting policy from the owner's
  notes: 20 XP per distinct, explicitly recorded submission; levels every 100 XP; no XP for Save, Open, Add to Today, Prepare,
  reload or repeated status changes; **rejection and non-response never remove XP**; no punitive streaks. Never reward volume
  for its own sake or an incentive to spam irrelevant applications. XP is not tied to the application quota.
  Changing these numbers is the owner's call; building the ledger needs a held migration (see the handoff).
- **Skill trees, achievements, cosmetics, campaigns** are welcome. Recognise skills the person already demonstrates; show
  transferable skills and alternative paths; never wipe progress.
- **Selectable level-up rewards** (opportunity, skill gap analysis, preparation) are future work; they must never fabricate
  results (if five relevant roles do not exist, say so).
- Avoid leaderboards that reward mass applying.

## 6. Qualification honesty (shapes the UI)

- Each stated requirement is judged on its own; a missing mandatory requirement is never cancelled by unrelated skills.
- Cite the posting text behind each judgement. Show **Posting age unknown** when there is no reliable date.
- Recommend Prioritize, Stretch, Skip or Unknown, with reasons. Never turn an inference into a claim.
- Facts carry provenance: owner-confirmed, from a document, or inferred. Only owner-confirmed facts may fill a form field
  or back a cover-letter claim.

## 7. Interaction and quality bar

- First-run: short, skippable walkthrough (3 sentences, then pick a track, pick one role, plan it for today), plus a
  permanent Help page one click away. The quick start must work with keyboard and touch.
- Directional card transitions, small drag-follow, snap-back under the threshold, clear save/recruit confirmation. Keep
  motion short. **Honour `prefers-reduced-motion`.**
- Body text 14 to 16 px or larger, interactive targets at least 44 px, visible focus, labelled form fields, sensible
  reading order, no horizontal overflow at 320 px, usable at 200% zoom, contrast measured (not guessed).
- Login uses the shared brand, visible labels, show/hide password, confirm password on sign-up, and clear errors.
  (Show/hide and confirm are already built; password recovery is not.)
- Recruiting or saving a role never implies an application was submitted. Applying is always an explicit action.
- Verify at desktop, tablet and 320 to 390 px, keyboard-only and with a screen reader, before calling anything done.
  Take screenshots with fictional data only, at desktop, tablet and mobile, for every route, with interaction evidence and a
  cohesion check (one type scale, colour system, component set and motion language across all routes); see
  "Visual verification" in `docs/astra-handoff.md`. The result must read as one product, not separate working screens.

## 8. Needs the owner

1. Final choice of the visual style and character set once Astra shows options.
2. Any change to the XP numbers or the earning rules.
3. Whether professional mode is the default for some audiences.
4. Anything that stores new data (migrations are held until approved).
