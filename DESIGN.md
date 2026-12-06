# Design record

The single design record for the frontend. crafting-ui, Impeccable and cook all read and update this file; do not start a second one.

Status (2026-12-06): **phase 1 mockups drawn for the whole site except the forum**, in all three themes. Colours approved on the lesson puzzle card (2026-12-05); Blue leads. The forum gets these colours and a full redesign as phase 2. Nothing is wired into the React app yet. Mockups: [lesson mockups canvas](https://claude.ai/artifact/Fa84uPzFHg8928oNc1ZWsS).

## Direction

**Lit instruments.** Code is shown as a precise, lit instrument on a dark or frosted bench: panels catch light along their top edge, progress is a circuit trace that lights up node by node, and puzzle pieces are chips. Emulated, not cloned, from the Refero style *AuthKit — luminous circuit theater* (`43118536-96b4-42d4-9311-04d098fbf7be`).

Borrowed: the near-black canvas with cool light, inset top-rim lighting instead of drop shadows, glowing capsule buttons, circuit nodes and traces, quiet copy.

Not borrowed: AuthKit's purple (the owner prefers blue), its wordmark monument and product fan, its commercial fonts (aeonikPro, Untitled Sans), gradient-clipped heading text (Impeccable bans it; headings glow with a text-shadow instead), uppercase or ruled eyebrows, ambient looping animation inside lessons. Corner registration dots on panels were tried and removed in the audit pass.

Colour rules from the owner: no purple, no orange or amber, no burgundy or mauve anywhere. In the dark themes the error colour never tints a surface (a rose wash over near-black reads burgundy, over navy it reads mauve); it goes only on text, icons and rings.

## Themes

All three are required. **Blue is the lead direction** (owner, 2026-12-05): design new screens in Blue first, then map Light and Dark. The learner picks a theme in two places, both saved to their profile: the theme row in the avatar menu and Settings → Appearance. Never in the lesson header.

| Theme | Canvas | Character |
|---|---|---|
| Light, "frost" | `#f3f6fa` | White glass panels, ink-blue headings, cobalt actions |
| Dark, "graphite" | `#0a0b0e` | Neutral near-black, silver light, blue only on actions and progress |
| Blue, "midnight" | `#071530` | Deep navy canvas, icy-blue glowing headings, the closest to the reference |

Every desktop page has a Light and a Dark board on the canvas. Phone boards are drawn in Blue only, because a theme changes colour tokens and never layout.

## Tokens

Role names, one value per theme. These become Tailwind 4 `@theme` variables; the code is the source of truth once wired.

| Role | Light | Dark | Blue | Intent |
|---|---|---|---|---|
| `canvas` | `#f3f6fa` | `#0a0b0e` | `#071530` | The bench everything sits on |
| `text-strong` | `#0b1b33` | `#eef1f5` | `#e6f2ff` | Titles, chip labels |
| `text` | `#33445c` | `#b4bcc8` | `#a9c1e0` | Body copy |
| `muted` | `#566479` | `#8a93a0` | `#86a1c6` | Labels, meta (≥ 6:1) |
| `head` + `glow` | `#0e2548` | `#f2f4f7` | `#dff1ff` | Headings, lit by a soft text-shadow in the accent |
| `accent` / `on-accent` | `#1f5fd1` / `#fff` | `#7cb8ff` / `#06101f` | `#a8d6ff` / `#06162f` | Primary action, done progress, the active-section dot |
| `focus` | `#1f5fd1` | `#a9d0ff` | `#cfe8ff` | 2px focus outline, offset 3px, on `:focus-visible` only |
| `edge` | 10% ink | 9% white | 12% ice | Hairlines between regions; never the only boundary of a control |
| `edge-s` | `#6f7c8f` | 42% white | 50% ice | Input and slot boundaries (≥ 3:1) |
| `chip-edge` | 52% ink | 40% white | 44% ice | Puzzle-piece outline (≥ 3:1 on the code panel) |
| `rim` | white | 14% white | 20% ice | Inset top highlight that replaces drop shadows |
| `code` | `#ffffff` | `#050608` | `#040d20` | Code panel, form inputs, raised panels |
| `ln` | `#5f6b7d` | `#7a828e` | `#7690b8` | Line numbers |
| `warn-bg` (wrong-line highlight) | `#dff1ff` | `#071530` | `#0f2347` | Light and Dark match their verdict band (Blue's ice, Blue's navy). Blue uses a lighter navy instead of its graphite band, because graphite was invisible on the navy code panel (1.02:1); `#0f2347` lifts it to 1.25:1 and keeps line numbers at 4.8. Never a translucent error colour |
| `warn-edge` (band top border) | 30% cobalt | 16% white | 20% ice | Neutral; the error is carried by `warn` text, the icon, the line number, the slot ring and the wavy underline |
| syntax `kw` | `#1b4fb5` | `#7cb8ff` | `#8fc8ff` | Keywords |
| syntax `str` | `#0e7a50` | `#8fd9b6` | `#8fe6c4` | Strings |
| syntax `fn` | `#00708a` | `#7fd8ec` | `#8be3f5` | Function names (teal/cyan) |
| syntax `num` | `#6b6400` | `#e9e59a` | `#f0ea9e` | Numbers (olive/lemon). No purple and no orange in any theme |
| `ok` | `#0e7a50` | `#52d6a2` | `#62e2b6` | Correct, saved, solved |
| `warn` | `#a8233c` | `#ff7d93` | `#ff9090` | Not quite, form errors, delete. Rose (Blue: a true red, hue 0, so it cannot drift toward purple). Darker than `ok` in every theme, and always paired with an icon or a shape, so it never relies on hue alone |

Contrast measured (WCAG ratio, alpha layers composited over the canvas or code panel), lowest theme first:
body 9.1, muted 6.0, line numbers 5.1, input and slot edges 3.5, piece outlines 3.1, focus ring 5.4, primary button label 5.8, `ok` on canvas 5.4, `warn` on the footer tint 5.8 (light; dark 7.4, blue 7.5), `warn` line number on the tinted code line 6.3 (light; dark 7.7, blue 8.1), body on the footer tint 8.2, syntax colours 5.1 (light `str`) and up; light `num` 6.1.
A scan of every text element on all 30 Light and Dark page boards found nothing under 4.5:1; the lowest was 4.87 (a playground line number). The scan does not measure text over gradients.
Lightness gap between `ok` and `warn` is small in light (relative luminance 0.15 vs 0.10); the icon and underline carry the difference there.

## Type

- Headings: **Manrope** 500/600, a rounded grotesk.
- Body and UI: **Instrument Sans** 400/500/600. Not Inter.
- Code: **JetBrains Mono** 400/500.

| Use | Desktop | Phone (≤ 600px) |
|---|---|---|
| Page heading | 40/48 Manrope 500 | 26/32 |
| Lesson card title | 34/42 Manrope 500 | 20/26 Manrope 600 |
| Lesson prompt, reading body | 17/28 | 15/21–23 |
| Code in the puzzle card | 15/32 | 13/24 |
| Code blocks (blog) | 14/24 | 13/24 |
| Verdict heading | 18/26 Manrope 600 | 16/22 |
| Feedback and meta text | 14/20 | 13–14/18–20 |
| Blog title / lede / prose | 40/48 / 19/29 / 17/28 | scaled down in the same steps |

The phone scale was matched to lesson screens in Mimo, Duolingo, Coursera and Revolut after the owner found the first phone pass too big.

## Layout and responsiveness

- Pages use a 1120px content column with 32px gutters (16px on phones); reading pages (blog post, lesson cards) are narrower, 720–760px.
- Responsive rules are container queries on the page shell (`@container site (max-width: 600px)`), so a component behaves the same wherever it is placed.
- Touch targets are 44px tall. Filters and segmented controls scroll sideways on phones instead of wrapping.
- Lesson pages have no site header or footer: a focused header with a close button, the course and lesson name, and the progress trace.

## Components

**Frame**
- **Header:** brand mark (a lit ring), sections Home, Courses, Exercises, Playground, Blog, Forum. The current section is marked by a small glowing node dot under its label, not a pill or an underline. Signed out: Log in (quiet) and Sign up (capsule). Signed in: an avatar button.
- **Avatar menu:** name and handle, Dashboard, Profile, Settings, the theme row (Light / Dark / Blue radio with mini swatches, "Saved to your profile"), Log out.
- **Phone header:** brand plus a 44px menu button that opens a full sheet with the same items.
- **Footer:** Learn, Community and Account columns, real pages only.

**Actions**
- **Primary button:** filled pill in `accent`, 44px tall, inset top highlight, soft accent glow (the only exterior shadow in the system).
- **Secondary button:** glowing capsule, a `wash` fill with a `ring` edge.
- **Quiet button:** text only, 40px, for Copy, Start over and similar.
- **Destructive:** rose outline and rose text, never a rose fill.

**Forms**
- **Input:** 44px, `code` surface, 10px radius. Focus: 1.5px accent ring plus a 4px wash halo. Error: 1.5px rose ring and a message with an icon under the field; the field keeps its value.
- **Segmented control:** pill track in `wash`; the chosen option gets `wash-s` and a `ring` edge.
- **Switches, radio lists, theme preview cards** (Settings): the chosen card has an accent ring and a filled radio.

**Progress and status**
- **Progress trace:** done nodes lit and joined by an accent line, the current node a ring with a halo, future nodes hollow. A mini version (8px nodes) shows course progress in lists.
- **Tags:** 24px pills on `wash`; a solved tag uses `ok` text with a tick.
- **Week trace** (Dashboard): seven nodes, one per day, lit on days with practice.

**Code**
- **Code panel:** `code` surface, filename strip, 32px lines; inline slots and type-in blanks never change the line height. Depth is the inset `rim` plus the `edge` ring.
- **Code block** (blog, reading cards): language label and a quiet Copy button in a header strip, line numbers in `ln`.
- **Output readout:** under the code, what the program printed; on phones one compact row.

**Lesson puzzle card**
- **Pieces:** chips, 44px tall, inset rim, `chip-edge` outline, no exterior shadow. A placed piece leaves a dashed outline in the bank and drops out of the tab order. Number keys place pieces; the key hints show only for a fine pointer.
- **Check:** disabled (`aria-disabled`) until a piece changes after the last check.
- **Wrong answer:** the wrong piece returns to the bank, leaving a rose-ringed empty gap in the line; correct pieces stay with an `ok` tick (× on hover or focus to remove); the line gets the `warn-bg` highlight and a rose line number; the feedback names the gap by line and says how many are right ("2 of 3 right"). No one-sided stripe (Impeccable bans it).
- **Verdict band, the "lit shelf":** a sticky, full-width band with an inset top rim and a soft spot of light from above. Each theme borrows another theme's solid colour: Light `#dff1ff` (Blue's ice), Dark `#071530` (Blue's navy), Blue `#0a0b0e` (Dark's graphite).
- **Hints:** two steps, and neither gives the answer away. After the second the button reads "No more hints".
- **Leaving:** the close button says progress is saved; Start over sits in the file strip.

**Reading**
- **Callout:** `wash` with an accent `ring` and an accent icon, for tips and notes. Warning and danger callouts get a rose ring and icon, never a rose fill.
- **Quote:** accent left border.
- **Byline:** initials avatar, author, date, reading time.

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

## Open

- **Not drawn yet:** the quiz card, empty states beyond Profile's, 404 and error pages, featured images and the AI summary on blog posts. The forum is phase 2.
- **Gaps in the app that the mockups assume away:** there are no `/profile` or `/settings` routes; the Dashboard page is a stub; the footer links to pages that do not exist; the nav still shows "Exercise Demo".
- **Mockup copy is invented** (lesson text, blog posts, the user "Sam Rivera"); the database only holds test pages.
- **Motion plan** (crafting-ui parts 3–4): not written yet. Drawn so far: the verdict band rises in (0.32s, ease-out) and only fades (0.2s) under reduced motion.
- **Next:** Impeccable `document` merges its canonical sections into this file; then a final critique; then the tokens move into Tailwind 4 `@theme`.
