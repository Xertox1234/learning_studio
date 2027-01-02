# Practice sessions

"Three quick jobs" on the phone app's Practice tab: a session of about two minutes in which the
talking tutors set three jobs, and the learner's code really changes a page. One folder per session.
Design: `docs/superpowers/specs/2026-12-31-practice-sessions-design.md`.

```
content/practice/<name>/
  session.json
  pictures/        the large shape, and what the session's own page shows; optional
```

`manage.py check_sessions` lists everything that is wrong with the scripts. CI runs it, and plays
every session in a browser with each of its answers (`frontend/tests/practice/`).

## Putting one on the site

`manage.py load_session content/practice/<name> <recordings>` checks a script, joins it with its
recordings and saves it. The recordings are a folder for each character (`alto/`, `orb/`, …), in it
an MP3 for each line with a `.json` of the same name: `text` (the words without stars), `duration` in
seconds, and `mouth`, 30 pairs of numbers a second from 0 to 100, how open and how round. Orb and
Shard have no moving mouth: for them "open" is how loud the voice is.

A new session goes last and is **not in use**: play it through in the app, then switch it on in
Wagtail, where its place can be changed too. Loading it again replaces the script, also for someone
who is halfway.

## The script

`frontend/src/practice/script.ts` has the format as types; `moon-cafe` is the one to copy. What the
types don't say:

- **Three parts, three different kinds.** Alto asks `put` (drag a piece into the gap), Orb `call`
  (which page will it make?), Shard `find` (tap the tag that did it), Joe `match` (put the lines in
  order). The end lines are said by the third part's character.
- **Lines, characters and tags count from 0.** `[1, 2]` in `find` is the third tag on the second line.
- **Every part stands alone.** `start` is the whole code when it opens, because a learner can come
  back in the middle. It need not be what the part before it ended with.
- **A step's `line` and `does` run together**, and the next step waits for both. Typing, a
  line of light and the light going down hold up the effects after them; the others don't.
- **Every wrong answer is explained when it is picked, in words of its own.** In `find`, one reply may
  cover several places only when they are the same tag. Each place names the words it lights up on the
  page: `[line, tag, "words"]`.
- **`misplaced` in `match` needs no words for the last line.** Joe speaks about the first line that is
  out of place, and that is never the last one.
- **`*stars*` mark the bright words.** Everything else in `say` is shown as it is, and it must be what
  the recording says. A figure may stand for a number: "9" is said "nine".
- **`look.page` styles the page that is shown.** Give sizes in `em`: the player sets the base size to
  fit the phone. It may not fetch anything.
- **Pictures** are WebP, PNG or JPEG, up to 200 KB. Code names them plainly: `<img src="cat.webp">`.
  A name that isn't there shows as a missing picture. `to` finds a picture by its `alt` or its name.
- At most six lines of code, and five in a part where tags are tapped.

| Effect | What happens |
|---|---|
| `{"code": [...]}` | the code, and the page with it, becomes this at once |
| `{"type": 1, "text": "Soup"}` | typed into line 1; or a new line, when 1 is the next number |
| `{"link": 0, "to": "Moon Café", "piece": "<h1>"}` | light runs from that piece of line 0 to those words on the page |
| `{"draw": "s"}` | the strokes of these elements are drawn; `look.page` must give them as a background with a size, as Moon Café does |
| `{"sway": true}` | the page swings a little |
| `{"light": "down"}`, `{"light": "up"}` | the light over the page goes down, and comes back with a sound |
