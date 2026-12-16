# Manual accessibility checklist (owner runs this; Phase 0 acceptance)

Automated checks already pass (axe zero violations, keyboard walk, forced-colors and text-spacing emulation, 200% zoom viewport).
They do **not** prove a screen reader or a real high-contrast display works. Only you can confirm these. Use fictional data only.
Budget about 45 minutes. Write results in the table at the end and commit nothing but this file.

## 0. Start the sandbox (about 3 minutes, needs 3 GB free disk and Docker)
In a terminal, in the repo folder, with Docker Desktop open:

    rm -f .env.sandbox        # only if a previous run left one; reset refuses to start otherwise
    npm run sandbox:reset
    npm run sandbox:dev

Open http://127.0.0.1:3102/login. Sign in with the fictional account `river@example.test` (the first entry of `accounts` in
`scripts/sandbox/fixtures.mjs`). The password is the random value saved in `.env.sandbox` as
`SANDBOX_PASSWORD_1`: run `grep SANDBOX_PASSWORD_1 .env.sandbox`, and type it yourself. When finished, stop the dev server with
Ctrl-C and then run `supabase stop --workdir <folder> --no-backup`, where `<folder>` is the "Disposable Supabase project directory" that `sandbox:reset` printed. Do not stop or reset while a stack is running without doing this first.

## 1. Screen reader: VoiceOver on macOS (Safari)
Turn on with Command+F5. Use Safari. VO is Control+Option. Turn off with Command+F5 when done.
1. Open `/workspace/discover`. Press VO+Command+H to jump through headings. **Expect:** one level-1 heading ("Choose a role to prepare"),
   job titles as level-2 headings, no skipped levels.
2. Press VO+U, open the Landmarks list. **Expect:** a banner, navigation, and exactly one main landmark.
3. Tab to a job's "Add to Today" button and press VO+Space. **Expect:** when you Tab to it VoiceOver says "Add to Today, button". After you press it,
   focus lands on a link and VoiceOver says "Prepare saved job, link"; you should also hear "Saved for today. Nothing submitted."
   Silence about the saved message is a **fail** (record it): the message is added at the same moment focus moves, which some screen
   readers skip.
4. Open `/workspace/import`, press "Preview import" with the box empty. **Expect:** VoiceOver announces "File is empty." without you
   moving to it.
5. Open `/workspace/operations`. Move through the table with VO+Command+T / arrow keys. **Expect:** a caption ("Applications,
   sortable"), column headers read with each cell, sort controls announced as buttons.
6. Open `/workspace/resume-library`. Find the upload form. **Expect:** each field announced with its label (Friendly name, Version
   label, file input) and the "Download original" link named clearly.
7. On any page, press Tab once. **Expect:** "Skip to content, link". Press Return. **Expect:** focus moves to the main content.
8. Open `/login` signed out. **Expect:** Email, Password, "Show" buttons announced with their purpose; the Sign in / Sign up forms
   announced as two separate forms named "Sign in" and "Create account".
Fail if: any control is announced with no name or the wrong name, a result message is silent, or focus is lost to the top of the page.

## 2. Real forced colors (Windows High Contrast) , or Chrome emulation if you have no Windows PC
- Windows: Settings > Accessibility > Contrast themes > pick "Aquatic" or "Desert", Apply. Open the app in Edge or Chrome.
- Mac fallback (emulation, say so in the results): Chrome > DevTools > More tools > Rendering > "Emulate CSS media feature
  forced-colors" > active. This repeats my emulation; a Windows pass is stronger.
Check `/login`, `/workspace`, `/workspace/operations`, `/workspace/contacts`, `/tracker`. **Expect:** every button has a visible edge
(including Sign in, Create, Save, Start as guest, and the red confirm button in "Delete" dialogs), links are underlined or clearly
coloured, and pressing Tab always shows a clear focus outline. Fail if a button looks like plain text or focus disappears anywhere.

## 3. Text spacing (WCAG 1.4.12)
In Chrome, open DevTools > Console on a page and paste:

    document.head.insertAdjacentHTML('beforeend','<style>*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}</style>')

Check `/workspace`, `/workspace/discover`, `/workspace/operations`, `/tracker` at normal width and in a narrow window (about 320 px
wide). **Expect:** no text is cut off, hidden or overlapping, and nothing needs sideways scrolling except the Operations table, which
may scroll inside its own box. Fail if words disappear behind other elements or buttons clip their labels.

## 4. Real 200% browser zoom
Make the browser window about 1440 px wide, then press Command+Plus (Control+Plus on Windows) until it shows 200%. Visit every page in
the sidebar: Today, Discover, Prepare (open a saved job first), Resumes, Contacts, Operations, Import, Help, Login. **Expect:** all
content is readable, no horizontal page scrolling (tables may scroll inside their box), no sticky bar covers more than a small strip,
and every control is still reachable and large enough to click. Then press Command+Plus to 400% on `/workspace`; the layout should
reflow to one column.

## 5. Keyboard only (unplug or ignore the mouse)
Only Tab, Shift+Tab, Return, Space, arrow keys and Escape. Do this whole journey: sign in; Discover; Add to Today; open Prepare; choose a
resume; Mark ready; open Import and preview a pasted list; open the quick-start tutorial; dismiss the hint; sign out.
**Expect:** you can finish everything, the focus outline is always visible, the order follows the visual layout, nothing traps you, and
dialogs (such as a delete confirmation) can be closed with Escape and return focus to where you were.

## Results (fill in)

| Check | Tool / browser / OS | Result (pass / fail) | What failed, with page and step |
|---|---|---|---|
| 1 Screen reader | VoiceOver + Safari |  |  |
| 2 Forced colors | Windows High Contrast / Chrome emulation |  |  |
| 3 Text spacing | Chrome |  |  |
| 4 200% zoom | Chrome |  |  |
| 5 Keyboard only | Chrome or Safari |  |  |

Send the table back; any failure becomes a narrowly scoped fix PR before development returns to Astra. Phase 0 accessibility is complete
only when every row says pass.
