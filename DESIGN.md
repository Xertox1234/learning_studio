---
name: Learning Studio
description: Lit instruments — learn Python by writing it, on a lit bench of code panels, chips and circuit traces
colors:
  midnight-canvas: "#071530"
  midnight-text-strong: "#e6f2ff"
  midnight-text: "#a9c1e0"
  midnight-muted: "#86a1c6"
  midnight-head: "#dff1ff"
  midnight-glow: "rgba(143,194,255,.38)"
  midnight-accent: "#a8d6ff"
  midnight-on-accent: "#06162f"
  midnight-focus: "#cfe8ff"
  midnight-wash: "rgba(170,205,255,.07)"
  midnight-wash-strong: "rgba(170,205,255,.14)"
  midnight-ring: "rgba(170,205,255,.32)"
  midnight-edge: "rgba(170,205,255,.12)"
  midnight-edge-strong: "rgba(170,205,255,.5)"
  midnight-chip: "rgba(170,205,255,.06)"
  midnight-chip-edge: "rgba(170,205,255,.44)"
  midnight-rim: "rgba(216,236,255,.2)"
  midnight-shadow: "rgba(0,6,20,.6)"
  midnight-code: "#040d20"
  midnight-code-plain: "#dbe9fb"
  midnight-line-number: "#7690b8"
  midnight-syntax-keyword: "#8fc8ff"
  midnight-syntax-string: "#8fe6c4"
  midnight-syntax-function: "#8be3f5"
  midnight-syntax-number: "#f0ea9e"
  midnight-ok: "#62e2b6"
  midnight-warn: "#ff9090"
  midnight-wrong-line: "#0f2347"
  midnight-band-edge: "rgba(170,205,255,.2)"
  midnight-verdict-band: "#0a0b0e"
  frost-canvas: "#f3f6fa"
  frost-text-strong: "#0b1b33"
  frost-text: "#33445c"
  frost-muted: "#566479"
  frost-head: "#0e2548"
  frost-glow: "rgba(31,95,209,.16)"
  frost-accent: "#1f5fd1"
  frost-on-accent: "#ffffff"
  frost-focus: "#1f5fd1"
  frost-wash: "rgba(31,95,209,.06)"
  frost-wash-strong: "rgba(31,95,209,.12)"
  frost-ring: "rgba(31,95,209,.30)"
  frost-edge: "rgba(16,42,84,.10)"
  frost-edge-strong: "#6f7c8f"
  frost-chip: "#ffffff"
  frost-chip-edge: "rgba(16,42,84,.52)"
  frost-rim: "#ffffff"
  frost-shadow: "rgba(15,40,80,.16)"
  frost-code: "#ffffff"
  frost-code-plain: "#1c2a3f"
  frost-line-number: "#5f6b7d"
  frost-syntax-keyword: "#1b4fb5"
  frost-syntax-string: "#0e7a50"
  frost-syntax-function: "#00708a"
  frost-syntax-number: "#6b6400"
  frost-ok: "#0e7a50"
  frost-warn: "#a8233c"
  frost-wrong-line: "#dff1ff"
  frost-band-edge: "rgba(31,95,209,.30)"
  frost-verdict-band: "#dff1ff"
  graphite-canvas: "#0a0b0e"
  graphite-text-strong: "#eef1f5"
  graphite-text: "#b4bcc8"
  graphite-muted: "#8a93a0"
  graphite-head: "#f2f4f7"
  graphite-glow: "rgba(200,215,235,.22)"
  graphite-accent: "#7cb8ff"
  graphite-on-accent: "#06101f"
  graphite-focus: "#a9d0ff"
  graphite-wash: "rgba(220,228,240,.05)"
  graphite-wash-strong: "rgba(220,228,240,.10)"
  graphite-ring: "rgba(220,228,240,.24)"
  graphite-edge: "rgba(220,228,240,.09)"
  graphite-edge-strong: "rgba(220,228,240,.42)"
  graphite-chip: "rgba(220,228,240,.05)"
  graphite-chip-edge: "rgba(220,228,240,.40)"
  graphite-rim: "rgba(240,244,250,.14)"
  graphite-shadow: "rgba(0,0,0,.6)"
  graphite-code: "#050608"
  graphite-code-plain: "#d5dae2"
  graphite-line-number: "#7a828e"
  graphite-syntax-keyword: "#7cb8ff"
  graphite-syntax-string: "#8fd9b6"
  graphite-syntax-function: "#7fd8ec"
  graphite-syntax-number: "#e9e59a"
  graphite-ok: "#52d6a2"
  graphite-warn: "#ff7d93"
  graphite-wrong-line: "#071530"
  graphite-band-edge: "rgba(220,228,240,.16)"
  graphite-verdict-band: "#071530"
typography:
  display:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 500
    lineHeight: "48px"
  headline:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 500
    lineHeight: "42px"
  title:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "26px"
  body:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "28px"
  body-ui:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: "22px"
  label:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: "20px"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "32px"
  code-block:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "24px"
rounded:
  slot: "7px"
  input: "10px"
  chip: "12px"
  callout: "14px"
  card: "16px"
  panel: "20px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  gutter: "32px"
  gutter-phone: "16px"
  column: "1120px"
components:
  button-primary:
    backgroundColor: "{colors.midnight-accent}"
    textColor: "{colors.midnight-on-accent}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-secondary:
    backgroundColor: "{colors.midnight-wash}"
    textColor: "{colors.midnight-text-strong}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-quiet:
    textColor: "{colors.midnight-text-strong}"
    rounded: "{rounded.pill}"
    height: "40px"
    padding: "0 14px"
  input:
    backgroundColor: "{colors.midnight-code}"
    textColor: "{colors.midnight-text-strong}"
    rounded: "{rounded.input}"
    height: "44px"
    padding: "0 14px"
  puzzle-piece:
    backgroundColor: "{colors.midnight-chip}"
    textColor: "{colors.midnight-text-strong}"
    typography: "{typography.code}"
    rounded: "{rounded.chip}"
    height: "44px"
  segmented-option-selected:
    backgroundColor: "{colors.midnight-wash-strong}"
    textColor: "{colors.midnight-text-strong}"
    rounded: "{rounded.pill}"
    height: "34px"
    padding: "0 14px"
  tag:
    backgroundColor: "{colors.midnight-wash}"
    textColor: "{colors.midnight-muted}"
    rounded: "{rounded.pill}"
    height: "24px"
    padding: "0 10px"
  code-panel:
    backgroundColor: "{colors.midnight-code}"
    textColor: "{colors.midnight-code-plain}"
    typography: "{typography.code}"
    rounded: "{rounded.card}"
  verdict-band:
    backgroundColor: "{colors.midnight-verdict-band}"
    textColor: "{colors.midnight-text}"
---

# Design System: Learning Studio

The single design record for the frontend. crafting-ui, Impeccable and cook all read and update this file; do not start a second one. The frontmatter above holds the tokens and is normative; the prose says where and why they apply. Token names are `<theme>-<role>`: `midnight-*` is Blue, `frost-*` is Light, `graphite-*` is Dark. The component tokens use Blue, the lead theme.

Status (2026-12-06): **phase 1 mockups drawn for the whole site except the forum**, in all three themes. Colours approved on the lesson puzzle card (2026-12-05); Blue leads. The forum was phase 2: it has these colours and fonts (PRs #123, #124) and was restyled to this file in PR #129 (restyle only: `forum.css`, `ForumLayout.tsx` and `components/ui/`; page markup stays upstream's). Nothing is wired into the React app yet, so these tokens were extracted from the mockups. Mockups: [lesson mockups canvas](https://claude.ai/artifact/Fa84uPzFHg8928oNc1ZWsS).

## Overview

**Creative North Star: "Lit Instruments"**

Code is shown as a precise, lit instrument on a dark or frosted bench: panels catch light along their top edge, progress is a circuit trace that lights up node by node, and puzzle pieces are chips. The light comes from above and inside the instrument, never from a drop shadow thrown across the page. Copy stays quiet and plain so the code is the brightest thing on screen.

Emulated, not cloned, from the Refero style *AuthKit — luminous circuit theater* (`43118536-96b4-42d4-9311-04d098fbf7be`). Borrowed: the near-black canvas with cool light, inset top-rim lighting, glowing capsule buttons, circuit nodes and traces, quiet copy. Not borrowed: AuthKit's purple (the owner prefers blue), its wordmark monument and product fan, its commercial fonts (aeonikPro, Untitled Sans), gradient-clipped heading text, uppercase or ruled eyebrows, ambient looping animation inside lessons. Corner registration dots on panels were tried and removed in the audit pass.

Density is calm: one task per screen in lessons, a 1120px column elsewhere, generous line height in code. Expression lives in light (rims, glows, the lit trace), not in ornament.

**Key Characteristics:**
- Three themes, Blue ("midnight") leading; a theme changes colour tokens, never layout.
- Depth from an inset top rim and a hairline ring; exterior shadows only for glow and for things that float.
- Progress drawn as a circuit trace of nodes and lines.
- Pills for actions, chips for puzzle pieces, rounded rectangles for panels.
- Error shown by shape and icon as well as colour, and never as a tinted surface in the dark themes.

## Colors

A cool, blue-led palette with one signal colour per theme, mint for correct and rose or red for not quite. No purple, orange, amber, burgundy or mauve anywhere (owner).

**Themes.** All three are required. **The Blue design ("midnight") is the lead direction** (owner, 2026-12-05): design new screens in it first, then map the other two. The learner picks a theme in the avatar menu (signed in, saved to their profile) or the top bar (signed out); never in the lesson header. A first visit follows the device: a dark device gets Dark (midnight), a light one Light (frost). Every desktop page has a Light and an Ultra Dark board on the canvas; phone boards are drawn in midnight only.

The labels the learner sees are not the internal names (owner, 2026-12-06):

| Label in the app | Internal name | Canvas token | Character |
|---|---|---|---|
| Light | `frost` | `frost-canvas` | White glass panels, ink-blue headings, cobalt actions |
| Dark | `midnight` (the Blue design) | `midnight-canvas` | Deep navy canvas, icy-blue glowing headings, the closest to the reference |
| Ultra Dark | `graphite` | `graphite-canvas` | Neutral near-black, silver light, blue only on actions and progress |

"Blue", "frost", "midnight" and "graphite" never appear as visible labels. Elsewhere in this file the canvas board names are used: "Blue" means midnight and "Dark" means graphite (the app's Ultra Dark).

### Primary
- **Ice Signal / Cobalt Signal / Silver-Blue Signal** (`*-accent`, with `*-on-accent` for text on it): the primary action, done progress nodes and lines, the active-section dot, accent icons in callouts.
- **Focus** (`*-focus`): the 2px focus outline, offset 3px, shown on `:focus-visible` only.

### Secondary
- **Syntax** (`*-syntax-keyword`, `-string`, `-function`, `-number`): keywords blue, strings green, function names teal or cyan, numbers olive (Light) or lemon (Dark, Blue).

### Tertiary (status)
- **Lit Mint** (`*-ok`): correct, saved, solved.
- **Signal Red / Deep Rose / Soft Rose** (`*-warn`): not quite, form errors, delete. Blue uses a true red (hue 0) so it cannot drift toward purple. Darker than `ok` in every theme.
- **Wrong line** (`*-wrong-line`): the highlight behind a wrong code line. Light and Dark match their verdict band (Blue's ice, Blue's navy). Blue uses a lighter navy instead of its graphite band, because graphite was invisible on the navy code panel (1.02:1); the lighter navy lifts it to 1.25:1 and keeps line numbers at 4.8.
- **Verdict band** (`*-verdict-band`): each theme borrows another theme's solid colour — Light takes Blue's ice, Dark takes Blue's navy, Blue takes Dark's graphite.
- **Band edge** (`*-band-edge`): the band's top border, neutral; the error is carried by text, icon, line number, ring and wavy underline.

### Neutral
- **Canvas** (`*-canvas`): the bench everything sits on. Most pages add a faint lattice and a spot of light at the top; lesson pages leave both out so nothing competes with the puzzle.
- **Text** (`*-text-strong` for titles and chip labels, `*-text` for body, `*-muted` for labels and meta at ≥ 6:1, `*-head` for headings lit by `*-glow`).
- **Code surface** (`*-code`): code panels, form inputs and raised panels; `*-code-plain` for unhighlighted code, `*-line-number` for line numbers.
- **Washes** (`*-wash`, `*-wash-strong`, `*-ring`): tinted fills and edges for secondary buttons, selected options, callouts and tags.
- **Edges** (`*-edge` hairlines between regions, `*-edge-strong` for input and slot boundaries at ≥ 3:1, `*-chip-edge` for puzzle pieces at ≥ 3:1 on the code panel).
- **Light and shade** (`*-rim` inset top highlight, `*-shadow` for the few exterior shadows).

### Named Rules
**The No Bruise Rule.** In the dark themes the error colour never tints a surface: a rose wash over near-black reads burgundy, over navy it reads mauve. It goes only on text, icons and rings. Translucent error fills are banned in every theme.

**The Two Signals Rule.** Correct and not-quite never rely on hue alone: the wrong piece also carries an icon, a ring and a wavy underline, and `warn` is darker than `ok` in every theme. In Light the luminance gap is small (0.15 vs 0.10), so the icon and underline carry the difference there.

**Contrast, measured** (WCAG ratio, alpha layers composited over the canvas or code panel, lowest theme first): body 9.1, muted 6.0, line numbers 5.1, input and slot edges 3.5, piece outlines 3.1, focus ring 5.4, primary button label 5.8, `ok` on canvas 5.4, `warn` on the footer tint 5.8 (light; dark 7.4, blue 7.5), `warn` line number on the tinted code line 6.3 (light; dark 7.7, blue 8.1), body on the footer tint 8.2, syntax colours 5.1 (light string) and up; light number 6.1. A scan of every text element on all 30 Light and Dark page boards found nothing under 4.5:1; the lowest was 4.87 (a playground line number). The scan does not measure text over gradients.

### As built (role tokens)
The colours above ship as role tokens (branch `feat/theme-tokens`):
- **Variables.** `frontend/src/styles/tokens.css` holds `--t-<role>` per `html[data-theme="frost|midnight|graphite"]`. `data-theme` is the only theme hook: there is no `dark` class and no `dark:` variant (removed 2026-12-08). The forum maps its own `--gt-*` names onto the role tokens in `src/forum/forum.css` and follows all three themes. `frontend/public/theme-init.js` sets the attribute before first paint; the profile field `UserProfile.theme` (blank = never chosen) wins once the learner signs in.
- **Utilities.** An `@theme inline` block in `frontend/src/styles/index.css` maps them to Tailwind: surfaces `bg-canvas`, `bg-panel`, `bg-panel-raised`, `bg-code`, `bg-footer`, `bg-chip`, `bg-wash`, `bg-wash-strong`; the primary action `bg-go` / `text-on-go` (`go-hover`, `go-press`); status `text-success` + `bg-success-wash`, `text-danger` + `bg-danger-wash`, `bg-info-wash`; text `text-strong`, `text-default`, `text-muted`, `text-head`, `text-accent`, `text-code-plain`, `text-line-number`, `text-syntax-*`; edges `border-edge`, `border-edge-strong`, `border-chip-edge`; focus `outline-focus`.
- **Renames.** This file's `ok` is the utility `success` and `warn` is `danger`; raised surfaces are `panel` and `panel-raised`; body text is `text-default`. The forum registers `surface`, `ok`, `warn`, `primary`, `line`, `ink` and others, and `@theme` names are global, so app utilities avoid them. Text-only roles live under `--text-color-*`, so `bg-muted` does not exist.
- **Edges.** `ring` and `edge` are decorative and sit below 3:1 (owner, 2026-12-06); anything that identifies a control uses `edge-strong` or `chip-edge`, and focus always uses `focus`.
- **One primary.** Each view has one `go` button; other actions are chips (`bg-chip border-chip-edge`).
- **Editors.** CodeMirror colours come from `tokenEditorTheme(isDark)` / `tokenHighlighting` in `frontend/src/components/code-editor/tokenTheme.ts`; the single `theme !== 'frost'` check only sets CodeMirror's dark flag.
- **Guard.** `npm run lint` runs `frontend/scripts/check-colours.mjs`, which fails on palette classes, `dark:` variants, arbitrary colour values and colour literals anywhere in `frontend/src` outside the forum and `tokens.css`.

## Typography

**Display Font:** Manrope (with system-ui)
**Body Font:** Instrument Sans (with system-ui). Not Inter.
**Mono Font:** JetBrains Mono (with ui-monospace)

**Character:** a rounded grotesk for headings, lit by a soft glow, over a crisp, slightly narrow sans for reading and UI; the mono carries the code that the whole product is about.

### Hierarchy
- **Display** (Manrope 500, 40/48; phone 26/32): page headings, blog titles.
- **Headline** (Manrope 500, 34/42; phone 20/26 at 600): lesson card titles.
- **Title** (Manrope 600, 18/26; phone 16/22): the verdict heading, panel titles.
- **Body** (Instrument Sans 400, 17/28; phone 15/21–23): lesson prompts, reading cards, blog prose. Blog lede 19/29.
- **Body UI** (Instrument Sans 500, 15/22): navigation, buttons.
- **Label** (Instrument Sans 500, 14/20; phone 13–14/18–20): field labels, meta, feedback text.
- **Code** (JetBrains Mono 400, 15/32 in the puzzle card, 14/24 in blocks; phone 13/24).

### Named Rules
**The Lesson-Phone Scale Rule.** Phone type follows lesson apps people already use (matched to Mimo, Duolingo, Coursera and Revolut after the owner found the first phone pass too big): title 20/26, prompt 15/21, code 13/24, pieces 14 at 44px tall.

**The Glow, Not Gradient Rule.** Headings glow with a soft text-shadow in the accent; gradient-clipped text is banned.

## Layout

- Pages use a 1120px content column with 32px gutters (16px on phones); reading pages (blog post, lesson cards) are narrower, 720–760px.
- Responsive rules are container queries on the page shell (`@container site (max-width: 600px)`), so a component behaves the same wherever it is placed.
- Touch targets are 44px tall. Filters and segmented controls scroll sideways on phones instead of wrapping.
- Lesson pages have no site header or footer: a focused header with a close button, the course and lesson name, and the progress trace. The verdict band is sticky at the bottom.
- Spacing steps of 4, 8, 12, 16 and 24px inside components; 32px gutters and section gaps between them.

## Elevation & Depth

Depth is lit from inside: a raised surface gets a 1px inset highlight along its top edge (`rim`) and a 1px inset ring (`edge`), and that is usually all. Exterior shadows exist only for light (glows) and for things that genuinely float.

### Shadow Vocabulary
- **Rim and ring** (`inset 0 1px 0 rim, inset 0 0 0 1px edge`): every panel, card, code panel and input.
- **Node glow** (`0 0 8–10px glow`): lit progress nodes and the brand mark.
- **Halo** (`inset 0 0 0 2px accent, 0 0 0 4px wash-strong, 0 0 16px glow`): the current node, the success badge on the finished card.
- **Button glow** (`0 8px 24px -10px glow`, plus a 35% white inset top line): the primary button only.
- **Float** (`0 30px 60px -40px shadow`, up to `0 40px 80px -40px`): panels that float over the canvas — the avatar menu, the log-in panel, the home hero puzzle, the blog's featured panel.
- **Shelf lift** (`0 -18px 40px -24px shadow`): the sticky verdict band, lifting upward off the content.

### Named Rules
**The Lit-From-Within Rule.** If a surface sits in the page flow, it gets rim and ring only. A float shadow is for something that floats.

## Shapes

Pills for everything you press, rounded rectangles for everything that holds content, smaller radii as things get smaller: pill (9999px) for buttons, tags, segmented controls and the avatar; 20px for floating panels; 16px for cards, code panels and callouts in reading; 14px for lesson callouts; 12px for puzzle pieces; 10px for inputs; 7px for inline slots; 6px for inline code.

## Components

### Frame
- **Header:** brand mark (a lit ring), sections Home, Courses, Exercises, Playground, Blog, Forum. The current section is marked by a small glowing node dot under its label, not a pill or an underline. Signed out: Log in (quiet) and Sign up (capsule). Signed in: an avatar button.
- **Avatar menu:** name and handle, Dashboard, Profile, Settings, the theme row (Light / Dark / Blue radio with mini swatches, "Saved to your profile"), Log out.
- **Phone header:** brand plus a 44px menu button that opens a full sheet with the same items.
- **Footer:** Learn, Community and Account columns, real pages only.

### Buttons
Glowing and confident, never loud.
- **Primary:** filled pill in the accent, 44px tall, inset top highlight, the button glow.
- **Secondary:** glowing capsule, a wash fill with a ring edge.
- **Quiet:** text only, 40px, for Copy, Start over and similar.
- **Destructive:** rose outline and rose text, never a rose fill.
- **Focus:** the 2px focus outline on `:focus-visible`.

### Inputs / Fields
- **Style:** 44px, code surface, 10px radius, rim and ring.
- **Focus:** 1.5px accent ring plus a 4px wash halo.
- **Error:** 1.5px rose ring and a message with an icon under the field; the field keeps its value.
- **Segmented control:** pill track in wash; the chosen option gets the strong wash and a ring edge.
- **Switches, radio lists, theme preview cards** (Settings): the chosen card has an accent ring and a filled radio.

### Chips and tags
- **Tags:** 24px pills on wash; a solved tag uses `ok` text with a tick.

### Progress
- **Progress trace:** done nodes lit and joined by an accent line, the current node a halo, future nodes hollow. A mini version (8px nodes) shows course progress in lists.
- **Week trace** (Dashboard): seven nodes, one per day, lit on days with practice.

### Code
- **Code panel:** code surface, filename strip, 32px lines; inline slots and type-in blanks never change the line height.
- **Code block** (blog, reading cards): language label and a quiet Copy button in a header strip, line numbers.
- **Output readout:** under the code, what the program printed; on phones one compact row.

### Lesson puzzle card (signature)
- **Pieces:** chips, 44px tall, rim and `chip-edge` outline, no exterior shadow. A placed piece leaves a dashed outline in the bank and drops out of the tab order. Number keys fill the gap that carries the focus ring, Backspace removes the piece placed last and H asks for a hint; the key hints show only for a fine pointer. On phones the bank is a three-column grid.
- **Check:** disabled (`aria-disabled`) until a piece changes after the last check.
- **Wrong answer:** the wrong piece returns to the bank, leaving a rose-ringed empty gap in the line; correct pieces stay with an `ok` tick and a muted × beside it, always visible and brighter on hover or focus; the line gets the wrong-line highlight and a rose line number; the feedback names the gap by line and says how many are right ("2 of 3 right"), explains the mistake in plain words and links back to the reading card it builds on. The band takes the page's red rather than its own theme's, so a screen shows one red.
- **Verdict band, the "lit shelf":** sticky, full width, the verdict band colour, an inset top rim, a soft spot of light from above and the shelf lift. Rises in over 0.32s (`cubic-bezier(.16,1,.3,1)`); under reduced motion it only fades, over 0.2s. On phones the icon floats beside the heading so the explanation runs the full width, and the band leaves the pieces in view down to 375×812; since browser toolbars take more height than that, the built card also scrolls the pieces clear of the band when it appears.
- **Hints:** three, and free. The first two point the way; the third shows the answer. Hints never lower anything the learner sees; their use is recorded quietly so later practice can target weak spots. The button counts down ("Hint · 3 left"), and a line under the feedback says hints are free and that the third shows the answer.
- **Leaving:** the close button says progress is saved; Start over sits in the file strip.

### Reading
- **Callout:** wash with an accent ring and an accent icon, for tips and notes. Warning and danger callouts get a rose ring and icon, never a rose fill.
- **Quote:** accent left border.
- **Byline:** initials avatar, author, date, reading time.

## Do's and Don'ts

### Do:
- **Do** design new screens in Blue first, then check them in Light and Dark.
- **Do** give raised surfaces the inset rim and hairline ring, and keep float shadows for things that float.
- **Do** pair every error colour with an icon, a ring or an underline.
- **Do** keep touch targets at 44px and use the phone scale under 600px.
- **Do** show only fields and settings the data model actually has.

### Don't:
- **Don't** use purple, orange, amber, burgundy or mauve, in any theme.
- **Don't** tint a surface with the error colour in the dark themes, or use a translucent error fill anywhere.
- **Don't** use gradient-clipped text, uppercase or ruled eyebrows, or a one-sided coloured stripe on cards or code lines.
- **Don't** put the theme switch in the lesson header.
- **Don't** loop ambient animation inside lessons.

## Pages drawn (phase 1)

| Group | Pages | Notes |
|---|---|---|
| Lesson | puzzle card (after a wrong Check), reading card, finished card | The step player from the puzzle-lessons work, not the old single-column lesson page |
| Frame | header, avatar menu, phone sheet, footer | |
| Front door | Home (signed out), Log in, Sign up | Home leads with a solved mini puzzle as its hero and "Every lesson works the same way"; no invented statistics. Log in shows the password field focused; Sign up shows "username taken" |
| Learning | Courses, Course detail, Exercises, Playground | Signed in |
| Personal | Dashboard, Profile, Settings | Profile shows only fields that exist on `User` / `UserProfile` (bio, location, website, GitHub, experience level). Settings has one email switch because the model has one `email_notifications` boolean; visibility is Everyone / People you follow / Only you, mapping `public` / `friends` / `private` |
| Community | Blog list, Blog post | Public, so shown signed out |

Home, the course list, course detail and the blog are public (owner, 2026-12-06; PR #63). Lessons, exercises, the playground and the dashboard need an account.

## Motion plan: the tutor

The tutor attends to the learner. Everything here answers something the learner did; nothing starts by itself, so the five-second limit on the tutor's own motion (`MOVE_SECONDS`, WCAG 2.2.2) stands.

| Element | Trigger | What changes | Easing | What moves first | Reduced motion |
|---|---|---|---|---|---|
| Tutor's eyes | Pointer moves; focus enters a field; typing | Eyes turn toward the pointer, or the text cursor (the field, where the browser gives the cursor no box). A full turn is 40% of the window's diagonal away (`gazeReach`) | Exponential, about 0.09s | The eyes | Still portrait: no eyes to move |
| Tutor's body | The same | Turns up to 12 degrees to the same side (`TURN_REACH`), also while the tutor is held still | Exponential, about 0.32s | After the eyes | Still portrait |
| Tutor at rest | Pointer leaves the page; the window loses focus; the lesson opens | Looks at the visible part of the lesson card, not straight ahead | As above | The eyes | Still portrait |
| Tutor, card and bar | Chat opens or closes on a layout 1024px or wider | Each slides from its old place to its new one (`useGlide`); a second press mid-way carries on from where each is | `cubic-bezier(.16,1,.3,1)`: card and bar 0.32s, tutor and its chat button 0.46s | Card and bar; the tutor arrives last | No slide: the layout changes at once |

Many times a minute (pointer, typing): eyes and a small turn only, no travel. A few times a session (chat opens): the one slide.

## Open

- **Not drawn yet:** the quiz card, empty states beyond Profile's, 404 and error pages, featured images and the AI summary on blog posts. The forum was restyled without mockups: its boards are captures of the real pages (PR #129). Its dialogs, poll card and error states were not captured.
- **Gaps in the app that the mockups assume away:** there are no `/profile` or `/settings` routes; the Dashboard page is a stub; the footer links to pages that do not exist; the nav still shows "Exercise Demo".
- **Mockup copy is invented** (lesson text, blog posts, the user "Sam Rivera"); the database only holds test pages.
- **Motion plan** (crafting-ui parts 3–4): written for the verdict band and the tutor (below); nothing else yet.
- **Next:** the lesson-card restyle (project 3) builds on the role tokens; re-extract this file's frontmatter from `tokens.css` with `/impeccable document` once it lands.
