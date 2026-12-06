# Design record

The single design record for the frontend. crafting-ui, Impeccable and cook all read and update this file; do not start a second one.

Status: **colours approved on the lesson puzzle card** (2026-12-05); Blue leads. Mockup extras and further screens still open. Mockups: [lesson mockups canvas](https://claude.ai/artifact/Fa84uPzFHg8928oNc1ZWsS).

## Direction

**Lit instruments.** Code is shown as a precise, lit instrument on a dark or frosted bench: panels catch light along their top edge, progress is a circuit trace that lights up node by node, and puzzle pieces are chips. Emulated, not cloned, from the Refero style *AuthKit — luminous circuit theater* (`43118536-96b4-42d4-9311-04d098fbf7be`).

Borrowed: the near-black canvas with cool light, inset top-rim lighting instead of drop shadows, glowing capsule buttons, circuit nodes and traces, registration dots on instrument panels, quiet copy.

Not borrowed: AuthKit's purple (the owner prefers blue), its wordmark monument and product fan, its commercial fonts (aeonikPro, Untitled Sans), gradient-clipped heading text (Impeccable bans it; headings glow with a text-shadow instead), uppercase or ruled eyebrows, ambient looping animation inside lessons.

## Themes

All three are required. **Blue is the lead direction** (owner, 2026-12-05): design new screens in Blue first, then map Light and Dark. The learner picks a theme in their profile settings, not from the lesson header.

| Theme | Canvas | Character |
|---|---|---|
| Light, "frost" | `#f3f6fa` | White glass panels, ink-blue headings, cobalt actions |
| Dark, "graphite" | `#0a0b0e` | Neutral near-black, silver light, blue only on actions and progress |
| Blue, "midnight" | `#071530` | Deep navy canvas, icy-blue glowing headings, the closest to the reference |

## Tokens

Role names, one value per theme. These become Tailwind 4 `@theme` variables; the code is the source of truth once wired.

| Role | Light | Dark | Blue | Intent |
|---|---|---|---|---|
| `canvas` | `#f3f6fa` | `#0a0b0e` | `#071530` | The bench everything sits on |
| `text-strong` | `#0b1b33` | `#eef1f5` | `#e6f2ff` | Titles, chip labels |
| `text` | `#33445c` | `#b4bcc8` | `#a9c1e0` | Body copy |
| `muted` | `#566479` | `#8a93a0` | `#86a1c6` | Labels, meta (≥ 6:1) |
| `head` + `glow` | `#0e2548` | `#f2f4f7` | `#dff1ff` | Headings, lit by a soft text-shadow in the accent |
| `accent` / `on-accent` | `#1f5fd1` / `#fff` | `#7cb8ff` / `#06101f` | `#a8d6ff` / `#06162f` | Primary action, done progress |
| `edge` | 10% ink | 9% white | 12% ice | Hairlines between regions; never the only boundary of a control |
| `edge-s` | `#6f7c8f` | 42% white | 50% ice | Input and slot boundaries (≥ 3:1) |
| `rim` | white | 14% white | 20% ice | Inset top highlight that replaces drop shadows |
| `code` | `#ffffff` | `#050608` | `#040d20` | Code panel |
| `warn-bg` (wrong-line highlight) | `#dff1ff` | `#071530` | `#0f2347` | Light and Dark match their verdict band (Blue's ice, Blue's navy). Blue uses a lighter navy instead of its graphite band, because graphite was invisible on the navy code panel (1.02:1); `#0f2347` lifts it to 1.25:1 and keeps line numbers at 4.8. Never a translucent error colour (reads burgundy or mauve on dark surfaces) |
| `warn-edge` (band top border) | 30% cobalt | 16% white | 20% ice | Neutral; the error is carried by `warn` text, the icon, the line number, the slot ring and the wavy underline |
| syntax `kw` | `#1b4fb5` | `#7cb8ff` | `#8fc8ff` | Keywords |
| syntax `str` | `#0e7a50` | `#8fd9b6` | `#8fe6c4` | Strings |
| syntax `fn` | `#00708a` | `#7fd8ec` | `#8be3f5` | Function names (teal/cyan) |
| syntax `num` | `#6b6400` | `#e9e59a` | `#f0ea9e` | Numbers (olive/lemon). No purple and no orange in any theme |
| `ok` | `#0e7a50` | `#52d6a2` | `#62e2b6` | Correct |
| `warn` | `#a8233c` | `#ff7d93` | `#ff9090` | Not quite. Rose (Blue: a true red, hue 0, so it cannot drift toward purple); the owner rejected orange and purple. Darker than `ok` in every theme, and the wrong piece also carries an icon and a wavy underline, so it never relies on hue alone |

Contrast measured (WCAG ratio, alpha layers composited over the canvas or code panel), lowest theme first:
body 9.1, muted 6.0, line numbers 5.1, input and slot edges 3.5, primary button label 5.8, `ok` on canvas 5.4, `warn` on the footer tint 5.8 (light; dark 7.4, blue 7.5), `warn` line number on the tinted code line 6.3 (light; dark 7.7, blue 8.1), body on the footer tint 8.2, syntax colours 5.1 (light `str`) and up; light `num` 6.1.
Lightness gap between `ok` and `warn` is small in light (relative luminance 0.15 vs 0.10); the icon and underline carry the difference there.
Not yet measured: focus ring against each canvas, placed (55%) chips, the theme switch's unselected labels.

## Type

- Headings: **Manrope** 500/600, a rounded grotesk.
- Body and UI: **Instrument Sans** 400/500/600. Not Inter.
- Code: **JetBrains Mono** 400/500.

## Components so far

- **Primary button:** filled pill in `accent`, 44px tall, inset top highlight, `Enter` key hint.
- **Secondary button:** glowing capsule, a `wash` fill with a `ring` edge.
- **Progress:** circuit trace. Done nodes are lit and joined by an accent line, the current node is a ring with a halo, future nodes are hollow.
- **Code panel:** `code` surface, filename strip, registration dots at the corners, 32px lines; inline slots and type-in blanks are 26px tall and never change the line height. No exterior shadow: depth is the inset `rim` plus the `edge` ring.
- **Puzzle pieces:** chips, 44px tall, with an inset rim and no exterior shadow; placed pieces drop to an outline at 55% opacity.
- **Wrong line:** highlighted in the band colour (see `warn-bg`), rose line number, rose ring and wavy underline on the wrong piece. No one-sided stripe (Impeccable bans it).
- **Exterior shadows:** only the primary button's soft accent glow.
- **Verdict footer:** a full-width band tinted `warn` or `ok`, with the verdict in Manrope and the explanation in body text. Owner choice (2026-12-05): each band is a solid colour borrowed from another theme, and the editor's wrong-line highlight uses the same colour. Light: `#dff1ff` (Blue's ice). Dark: `#071530` (Blue's navy). Blue: band `#0a0b0e` (Dark's graphite), highlight `#0f2347` (lighter navy). Lowest contrast on these: light `str` 4.6, light line numbers 4.7, Dark's rose on navy 7.4.

## Open

- The mockup goes beyond the built step player in places, for the owner to accept or drop: a "Show a hint" button, typed and tap-to-place gaps in one puzzle, the verdict wording, and Check shown active after a wrong answer (the built player enables Check only while answering).
- The lesson copy in the mockup is invented; the database only holds test pages.
- Not designed yet: reading and quiz cards, the finished card, the course list, home, exercise pages, forms, empty and error pages, the forum's mapping onto these tokens.
- Motion plan (crafting-ui parts 3–4): not written yet.
